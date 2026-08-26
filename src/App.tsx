/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Star, Zap, Shield, Trophy, Play, RotateCcw, Info, Volume2, VolumeX } from 'lucide-react';

// --- BGM Utility ---
class BGMManager {
  ctx: AudioContext | null = null;
  masterGain: GainNode | null = null;
  droneOsc: OscillatorNode | null = null;
  pulseOsc: OscillatorNode | null = null;
  droneGain: GainNode | null = null;
  pulseGain: GainNode | null = null;
  isPlaying = false;
  interval: number | null = null;

  start() {
    if (this.isPlaying) return;
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    
    this.ctx = new AudioContextClass();
    this.masterGain = this.ctx.createGain();
    this.masterGain.connect(this.ctx.destination);
    
    // Drone
    this.droneOsc = this.ctx.createOscillator();
    this.droneGain = this.ctx.createGain();
    this.droneOsc.type = 'sine';
    this.droneOsc.frequency.value = 65.41; // C2
    this.droneGain.gain.value = 0.1;
    this.droneOsc.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);
    this.droneOsc.start();

    // Pulse
    this.pulseOsc = this.ctx.createOscillator();
    this.pulseGain = this.ctx.createGain();
    this.pulseOsc.type = 'triangle';
    this.pulseOsc.frequency.value = 130.81; // C3
    this.pulseGain.gain.value = 0;
    this.pulseOsc.connect(this.pulseGain);
    this.pulseGain.connect(this.masterGain);
    this.pulseOsc.start();

    let tick = 0;
    this.interval = window.setInterval(() => {
      if (!this.ctx || !this.pulseGain) return;
      const now = this.ctx.currentTime;
      this.pulseGain.gain.setValueAtTime(0, now);
      this.pulseGain.gain.linearRampToValueAtTime(0.05, now + 0.1);
      this.pulseGain.gain.linearRampToValueAtTime(0, now + 0.3);
      
      if (tick % 8 === 0) {
        this.pulseOsc!.frequency.setValueAtTime(130.81, now); // C3
      } else if (tick % 8 === 4) {
        this.pulseOsc!.frequency.setValueAtTime(155.56, now); // Eb3
      }
      tick++;
    }, 500);

    this.isPlaying = true;
  }

  stop() {
    if (!this.isPlaying) return;
    this.droneOsc?.stop();
    this.pulseOsc?.stop();
    this.droneOsc?.disconnect();
    this.pulseOsc?.disconnect();
    this.droneGain?.disconnect();
    this.pulseGain?.disconnect();
    this.masterGain?.disconnect();
    if (this.interval) clearInterval(this.interval);
    this.isPlaying = false;
  }

  setMuted(muted: boolean) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.1);
    }
  }
}
const bgm = new BGMManager();

// --- Sound Utility ---
const playSound = (type: 'pop' | 'bonus' | 'hazard' | 'explosion' | 'start' | 'gameover' | 'event' | 'hit', muted: boolean) => {
  if (muted) return;
  
  const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContextClass) return;
  
  const ctx = new AudioContextClass();
  const now = ctx.currentTime;

  const createOscillator = (freq: number, targetFreq: number, duration: number, oscType: OscillatorType = 'sine', volume = 0.3) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = oscType;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(targetFreq, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  };

  switch (type) {
    case 'pop':
      createOscillator(800, 100, 0.1);
      break;
    case 'hit':
      createOscillator(400, 200, 0.05, 'square', 0.1);
      break;
    case 'bonus':
      createOscillator(400, 1200, 0.3, 'triangle');
      break;
    case 'hazard':
      createOscillator(150, 50, 0.4, 'sawtooth', 0.2);
      break;
    case 'explosion': {
      const bufferSize = ctx.sampleRate * 0.5;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1000, now);
      filter.frequency.exponentialRampToValueAtTime(40, now + 0.5);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.5, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.5);
      break;
    }
    case 'start':
      createOscillator(200, 800, 0.6, 'square', 0.15);
      break;
    case 'gameover':
      createOscillator(600, 50, 1.2, 'sine', 0.3);
      break;
    case 'event':
      createOscillator(1000, 1200, 0.1, 'sine', 0.2);
      setTimeout(() => createOscillator(1200, 1000, 0.1, 'sine', 0.2), 100);
      break;
  }
};

interface StarData {
  id: number;
  x: number;
  y: number;
  size: number;
  color: string;
  type: 'normal' | 'bonus' | 'hazard' | 'supernova' | 'binary';
  speed: number;
  linkId?: number;
}

interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
}

interface CosmicEvent {
  type: 'supernova' | 'binary' | 'storm';
  title: string;
  description: string;
  duration: number;
}

export default function App() {
  const [gameState, setGameState] = useState<'start' | 'playing' | 'gameover'>('start');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [stars, setStars] = useState<StarData[]>([]);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [multiplier, setMultiplier] = useState(1);
  const [timeLeft, setTimeLeft] = useState(30);
  const [activeEvent, setActiveEvent] = useState<CosmicEvent | null>(null);
  const [muted, setMuted] = useState(false);
  
  const nextStarId = useRef(0);
  const nextParticleId = useRef(0);
  const gameLoopRef = useRef<number | null>(null);
  const lastSpawnTime = useRef(0);
  const lastEventTime = useRef(0);

  const spawnStar = useCallback((forceType?: StarData['type'], customProps?: Partial<StarData>) => {
    const types: StarData['type'][] = ['normal', 'normal', 'normal', 'normal', 'bonus', 'hazard'];
    const type = forceType || types[Math.floor(Math.random() * types.length)];
    
    const colors = {
      normal: ['#fbbf24', '#f59e0b', '#d97706'],
      bonus: ['#10b981', '#34d399', '#6ee7b7'],
      hazard: ['#ef4444', '#f87171', '#fca5a5'],
      supernova: ['#8b5cf6', '#a78bfa', '#c4b5fd'],
      binary: ['#06b6d4', '#22d3ee', '#67e8f9']
    };

    const newStar: StarData = {
      id: nextStarId.current++,
      x: Math.random() * 90 + 5,
      y: -10,
      size: type === 'bonus' ? 40 : type === 'hazard' ? 50 : type === 'supernova' ? 80 : 30,
      color: colors[type][Math.floor(Math.random() * colors[type].length)],
      type,
      speed: (Math.random() * 0.5 + 0.2) * (1 + score / 3000),
      ...customProps
    };
    
    setStars(prev => [...prev, newStar]);
    return newStar;
  }, [score]);

  const triggerEvent = useCallback(() => {
    const events: CosmicEvent[] = [
      { type: 'supernova', title: 'SUPERNOVA ALERT', description: 'A massive star is collapsing! Neutralize it before it escapes.', duration: 8 },
      { type: 'binary', title: 'BINARY LINK', description: 'Twin stars detected. Destroy the pair for a massive bonus.', duration: 10 },
      { type: 'storm', title: 'METEOR STORM', description: 'A high-density cluster is passing through. Triple spawn rate!', duration: 10 }
    ];

    const event = events[Math.floor(Math.random() * events.length)];
    setActiveEvent(event);
    playSound('event', muted);

    if (event.type === 'supernova') {
      spawnStar('supernova', { x: 50, speed: 0.15 });
    } else if (event.type === 'binary') {
      const s1 = spawnStar('binary', { x: 30, speed: 0.25 });
      spawnStar('binary', { x: 70, speed: 0.25, linkId: s1.id });
    }

    setTimeout(() => setActiveEvent(null), event.duration * 1000);
  }, [spawnStar]);

  const createExplosion = (x: number, y: number, color: string, count = 12) => {
    const newParticles: Particle[] = [];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const speed = Math.random() * 5 + 2;
      newParticles.push({
        id: nextParticleId.current++,
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        life: 1
      });
    }
    setParticles(prev => [...prev, ...newParticles]);
  };

  const destroyStar = (id: number, x: number, y: number, color: string, type: StarData['type']) => {
    if (gameState !== 'playing') return;

    setStars(prev => {
      const star = prev.find(s => s.id === id);
      if (!star) return prev;

      if (type === 'supernova') {
        playSound('explosion', muted);
      } else if (type === 'hazard') {
        playSound('hazard', muted);
      } else if (type === 'bonus') {
        playSound('bonus', muted);
      } else {
        playSound('pop', muted);
      }

      createExplosion(x, y, color, type === 'supernova' ? 30 : 12);
      
      if (type === 'normal') {
        setScore(s => s + 10 * multiplier);
      } else if (type === 'bonus') {
        setScore(s => s + 50 * multiplier);
        setMultiplier(m => m + 1);
        setTimeout(() => setMultiplier(m => Math.max(1, m - 1)), 5000);
      } else if (type === 'hazard') {
        setScore(s => Math.max(0, s - 100));
        setMultiplier(1);
        document.body.style.backgroundColor = '#450a0a';
        setTimeout(() => { document.body.style.backgroundColor = 'black'; }, 100);
      } else if (type === 'supernova') {
        setScore(s => s + 500);
        setTimeLeft(t => t + 5);
      } else if (type === 'binary') {
        setScore(s => s + 100);
      }

      return prev.filter(s => s.id !== id);
    });
  };

  const startGame = () => {
    playSound('start', muted);
    setGameState('playing');
    setScore(0);
    setStars([]);
    setParticles([]);
    setMultiplier(1);
    setTimeLeft(30);
    setActiveEvent(null);
    lastSpawnTime.current = performance.now();
    lastEventTime.current = performance.now();
  };

  useEffect(() => {
    if (gameState !== 'playing') return;

    const update = (time: number) => {
      // Event trigger logic
      if (time - lastEventTime.current > 15000 && !activeEvent) {
        triggerEvent();
        lastEventTime.current = time;
      }

      // Spawn logic
      let spawnRate = Math.max(300, 1000 - score / 2);
      if (activeEvent?.type === 'storm') spawnRate /= 3;

      if (time - lastSpawnTime.current > spawnRate) {
        spawnStar();
        lastSpawnTime.current = time;
      }

      // Update stars
      setStars(prev => {
        const next = prev.map(s => ({ ...s, y: s.y + s.speed })).filter(s => s.y < 110);
        // If a normal star escapes, maybe penalize? For now just let it go.
        return next;
      });

      // Update particles
      setParticles(prev => 
        prev
          .map(p => ({
            ...p,
            x: p.x + p.vx,
            y: p.y + p.vy,
            life: p.life - 0.02
          }))
          .filter(p => p.life > 0)
      );

      gameLoopRef.current = requestAnimationFrame(update);
    };

    gameLoopRef.current = requestAnimationFrame(update);

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          setGameState('gameover');
          playSound('gameover', muted);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
      clearInterval(timer);
    };
  }, [gameState, score, spawnStar]);

  useEffect(() => {
    if (gameState === 'gameover' && score > highScore) {
      setHighScore(score);
    }
  }, [gameState, score, highScore]);

  useEffect(() => {
    bgm.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    if (gameState === 'playing') {
      bgm.start();
      bgm.setMuted(muted);
    } else {
      bgm.stop();
    }
    
    return () => {
      if (gameState === 'gameover') bgm.stop();
    }
  }, [gameState, muted]);

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden select-none font-sans">
      {/* Background Stars (Static/Ambient) */}
      <div className="absolute inset-0 pointer-events-none">
        {[...Array(50)].map((_, i) => (
          <div
            key={i}
            className="absolute rounded-full bg-white opacity-20"
            style={{
              width: Math.random() * 3 + 'px',
              height: Math.random() * 3 + 'px',
              top: Math.random() * 100 + '%',
              left: Math.random() * 100 + '%',
            }}
          />
        ))}
      </div>

      {/* UI Header */}
      <div className="absolute top-0 left-0 w-full p-6 flex justify-between items-start z-50 pointer-events-none">
        <div className="space-y-1">
          <div className="text-gray-400 text-xs font-mono uppercase tracking-widest">Score</div>
          <div className="text-4xl font-display font-bold text-white tabular-nums">
            {score.toLocaleString()}
          </div>
          {multiplier > 1 && (
            <motion.div 
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="inline-block px-2 py-0.5 bg-emerald-500/20 border border-emerald-500/50 rounded text-emerald-400 text-xs font-bold"
            >
              x{multiplier} MULTIPLIER
            </motion.div>
          )}
        </div>

        <div className="text-center">
          <div className="text-gray-400 text-xs font-mono uppercase tracking-widest">Time</div>
          <div className={`text-4xl font-display font-bold tabular-nums ${timeLeft < 10 ? 'text-red-500 animate-pulse' : 'text-white'}`}>
            {timeLeft}s
          </div>
        </div>

        <div className="text-right">
          <div className="text-gray-400 text-xs font-mono uppercase tracking-widest">Best</div>
          <div className="text-2xl font-display font-bold text-gray-300 tabular-nums">
            {highScore.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Mute Toggle */}
      <button 
        onClick={() => setMuted(!muted)}
        className="absolute bottom-6 right-6 p-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full text-gray-400 hover:text-white transition-all z-50 pointer-events-auto"
      >
        {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
      </button>

      {/* Game Area */}
      <div className="relative w-full h-full">
        {/* Event Banner */}
        <AnimatePresence>
          {activeEvent && (
            <motion.div
              initial={{ y: -100, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -100, opacity: 0 }}
              className="absolute top-32 left-1/2 -translate-x-1/2 w-full max-w-md px-6 py-3 bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl z-40 text-center"
            >
              <div className="text-amber-400 font-mono text-[10px] tracking-[0.2em] mb-1">{activeEvent.title}</div>
              <div className="text-white text-sm font-medium">{activeEvent.description}</div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {stars.map((star) => (
            <motion.div
              key={star.id}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.5, opacity: 0 }}
              className="absolute cursor-pointer flex items-center justify-center pointer-events-auto"
              style={{
                left: `${star.x}%`,
                top: `${star.y}%`,
                width: star.size,
                height: star.size,
                color: star.color,
              }}
              onPointerDown={() => destroyStar(star.id, star.x, star.y, star.color, star.type)}
            >
              {/* Trailing Light Effect */}
              {/* Outer Atmospheric Glow Trail */}
              <motion.div
                className="absolute bottom-1/2 left-1/2 -translate-x-1/2 pointer-events-none rounded-t-full origin-bottom"
                style={{
                  width: Math.max(star.size * 0.65, 12),
                  height: Math.max(star.size * 2.6, 50),
                  background: `linear-gradient(to top, ${star.color}b3 0%, ${star.color}40 45%, transparent 100%)`,
                  filter: `blur(5px)`,
                }}
                animate={{
                  opacity: [0.55, 0.9, 0.6, 0.85, 0.55],
                  scaleY: [0.9, 1.15, 0.95, 1.1, 0.9],
                  scaleX: [0.85, 1.1, 0.9, 1.05, 0.85],
                }}
                transition={{
                  duration: 0.7,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              />

              {/* Core Laser / Energy Streak Trail */}
              <motion.div
                className="absolute bottom-1/2 left-1/2 -translate-x-1/2 pointer-events-none rounded-t-full origin-bottom"
                style={{
                  width: Math.max(star.size * 0.22, 3),
                  height: Math.max(star.size * 2.0, 38),
                  background: `linear-gradient(to top, #ffffff 0%, ${star.color} 55%, transparent 100%)`,
                  filter: `drop-shadow(0 0 6px ${star.color})`,
                }}
                animate={{
                  opacity: [0.75, 1, 0.7, 0.95, 0.75],
                  scaleY: [0.92, 1.1, 0.95, 1.08, 0.92],
                }}
                transition={{
                  duration: 0.45,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              />

              {/* Trailing Stardust / Ember Sparks */}
              {[0, 1, 2, 3].map((idx) => (
                <motion.div
                  key={idx}
                  className="absolute rounded-full pointer-events-none -translate-x-1/2 -translate-y-1/2"
                  style={{
                    left: '50%',
                    top: '50%',
                    width: Math.max(star.size * 0.12, 3),
                    height: Math.max(star.size * 0.12, 3),
                    backgroundColor: idx % 2 === 0 ? '#ffffff' : star.color,
                    boxShadow: `0 0 6px ${star.color}, 0 0 2px #ffffff`,
                  }}
                  animate={{
                    y: [0, -star.size * (0.8 + idx * 0.55), -star.size * (1.8 + idx * 0.75)],
                    x: [0, (idx % 2 === 0 ? 1 : -1) * (idx * 2.5 + 2), (idx % 2 === 0 ? -1 : 1) * (idx * 2)],
                    opacity: [0.9, 0.5, 0],
                    scale: [1.2, 0.7, 0],
                  }}
                  transition={{
                    duration: 0.6 + idx * 0.18,
                    repeat: Infinity,
                    delay: idx * 0.12,
                    ease: 'easeOut',
                  }}
                />
              ))}

              {/* Pulsing Star Aura */}
              <motion.div
                className="absolute inset-0 rounded-full pointer-events-none"
                style={{
                  background: `radial-gradient(circle, ${star.color}66 0%, ${star.color}22 55%, transparent 75%)`,
                }}
                animate={{
                  scale: [1.2, 1.6, 1.2],
                  opacity: [0.6, 0.95, 0.6],
                }}
                transition={{
                  duration: 0.9,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              />

              <Star 
                className={`w-full h-full star-glow fill-current relative z-10`} 
                style={{ filter: `drop-shadow(0 0 10px ${star.color})` }}
              />
              {star.type === 'bonus' && <Zap className="absolute w-1/2 h-1/2 text-white relative z-20" />}
              {star.type === 'hazard' && <Shield className="absolute w-1/2 h-1/2 text-black relative z-20" />}
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Particles */}
        {particles.map((p) => (
          <div
            key={p.id}
            className="absolute rounded-full explosion-particle"
            style={{
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: '4px',
              height: '4px',
              backgroundColor: p.color,
              opacity: p.life,
              transform: `scale(${p.life * 2})`,
            }}
          />
        ))}
      </div>

      {/* Overlays */}
      <AnimatePresence>
        {gameState === 'start' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[100]"
          >
            <div className="max-w-md w-full p-8 text-center space-y-8">
              <motion.div
                initial={{ y: 20 }}
                animate={{ y: 0 }}
                className="space-y-2"
              >
                <h1 className="text-6xl font-display font-black tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-white to-gray-500">
                  STAR DESTROYER
                </h1>
                <p className="text-gray-400 font-medium">The galaxy is overflowing. Clean it up.</p>
              </motion.div>

              <div className="grid grid-cols-3 gap-4 text-sm">
                <div className="p-4 bg-white/5 rounded-xl border border-white/10 space-y-2">
                  <Star className="w-6 h-6 text-amber-400 mx-auto" />
                  <div className="font-bold text-amber-400">+10 pts</div>
                  <div className="text-xs text-gray-500">Normal Star</div>
                </div>
                <div className="p-4 bg-white/5 rounded-xl border border-white/10 space-y-2">
                  <Zap className="w-6 h-6 text-emerald-400 mx-auto" />
                  <div className="font-bold text-emerald-400">+50 pts</div>
                  <div className="text-xs text-gray-500">Bonus & Multiplier</div>
                </div>
                <div className="p-4 bg-white/5 rounded-xl border border-white/10 space-y-2">
                  <Shield className="w-6 h-6 text-red-400 mx-auto" />
                  <div className="font-bold text-red-400">-100 pts</div>
                  <div className="text-xs text-gray-500">Hazard Star</div>
                </div>
              </div>

              <button
                onClick={startGame}
                className="group relative px-8 py-4 bg-white text-black font-bold rounded-full overflow-hidden transition-all hover:scale-105 active:scale-95"
              >
                <div className="relative z-10 flex items-center gap-2">
                  <Play className="w-5 h-5 fill-current" />
                  START MISSION
                </div>
                <div className="absolute inset-0 bg-gradient-to-r from-amber-200 to-white opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            </div>
          </motion.div>
        )}

        {gameState === 'gameover' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center z-[100]"
          >
            <div className="max-w-md w-full p-8 text-center space-y-8">
              <div className="space-y-2">
                <Trophy className="w-16 h-16 text-amber-400 mx-auto mb-4" />
                <h2 className="text-4xl font-display font-bold">Mission Complete</h2>
                <p className="text-gray-400">You've cleared a significant sector.</p>
              </div>

              <div className="bg-white/5 rounded-2xl p-6 border border-white/10">
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-left">
                    <div className="text-xs text-gray-500 uppercase font-mono">Final Score</div>
                    <div className="text-3xl font-display font-bold">{score.toLocaleString()}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-gray-500 uppercase font-mono">Best Score</div>
                    <div className="text-3xl font-display font-bold text-amber-400">{highScore.toLocaleString()}</div>
                  </div>
                </div>
              </div>

              <button
                onClick={startGame}
                className="w-full flex items-center justify-center gap-2 px-8 py-4 bg-white text-black font-bold rounded-full transition-all hover:scale-105 active:scale-95"
              >
                <RotateCcw className="w-5 h-5" />
                RETRY MISSION
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer Info */}
      <div className="absolute bottom-4 left-0 w-full flex justify-center items-center gap-4 text-gray-600 text-[10px] font-mono uppercase tracking-widest z-50 pointer-events-none">
        <div className="flex items-center gap-1">
          <Info className="w-3 h-3" />
          TAP STARS TO DESTROY
        </div>
        <div className="w-1 h-1 bg-gray-800 rounded-full" />
        <div>SECTOR 7-G</div>
      </div>
    </div>
  );
}
