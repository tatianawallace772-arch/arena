import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { NovaPose } from '../types';

const POSE_META: Record<NovaPose, { src: string; label: string; mood: string; greeting: string }> = {
  idle: {
    src: '/nova/nova-idle.png',
    label: 'Ready',
    mood: 'Sparkling & ready to code!',
    greeting: "Hey there! Gingerbread Starr Nova is warmed up and ready to bake some stellar code with you!",
  },
  peace: {
    src: '/nova/nova-peace.png',
    label: 'Coding',
    mood: 'Goggles on — in the zone!',
    greeting: 'Peace and clean code! Put on your starry goggles and let us ship something unforgettable!',
  },
  excited: {
    src: '/nova/nova-excited.png',
    label: 'Building',
    mood: 'Full gingerbread turbo!',
    greeting: 'Woohoo! Everything is sizzling hot right out of the oven! Let us run it and watch it sparkle!',
  },
  playful: {
    src: '/nova/nova-playful.png',
    label: 'Celebration',
    mood: 'Sweet success!',
    greeting: 'Hehe, nailed it on the first try! That code is sweeter than frosted gingerbread!',
  },
};

const POSE_ORDER: NovaPose[] = ['idle', 'peace', 'excited', 'playful'];

interface NovaStageProps {
  pose: NovaPose;
  onChangePose: (pose: NovaPose) => void;
  isThinking: boolean;
  isSpeaking: boolean;
  audioLevel: number;
  statusLine: string;
  onSpeakGreeting: (text: string) => void;
  onStopSpeech: () => void;
}

export const NovaStage: React.FC<NovaStageProps> = ({
  pose,
  onChangePose,
  isThinking,
  isSpeaking,
  audioLevel,
  statusLine,
  onSpeakGreeting,
  onStopSpeech,
}) => {
  const [compact, setCompact] = useState(false);
  const meta = POSE_META[pose];

  const cyclePose = () => {
    const idx = POSE_ORDER.indexOf(pose);
    const next = POSE_ORDER[(idx + 1) % POSE_ORDER.length];
    onChangePose(next);
  };

  if (compact) {
    return (
      <div className="nova-stage-compact">
        <button className="nova-mini-avatar-btn" onClick={cyclePose} title="Click to switch Nova pose">
          <img src={meta.src} alt={`Gingerbread Starr Nova (${meta.label})`} className="nova-mini-img" />
          {isSpeaking && <span className="nova-speak-dot" />}
        </button>
        <div className="nova-mini-info">
          <div className="nova-mini-name">
            Gingerbread Starr Nova
            <span className={`nova-state-pill ${isThinking ? 'thinking' : isSpeaking ? 'speaking' : ''}`}>
              {isThinking ? 'Thinking...' : isSpeaking ? 'Speaking' : meta.label}
            </span>
          </div>
          <div className="nova-mini-sub">{statusLine || meta.mood}</div>
        </div>
        <div className="nova-mini-actions">
          <button
            className="icon-btn"
            onClick={() => (isSpeaking ? onStopSpeech() : onSpeakGreeting(meta.greeting))}
            title={isSpeaking ? 'Stop Fish Audio' : 'Hear Nova (Fish Audio)'}
          >
            {isSpeaking ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button className="icon-btn" onClick={() => setCompact(false)} title="Expand Nova Stage">
            <ChevronDown size={14} />
          </button>
        </div>
      </div>
    );
  }

  const ringScale = 1 + audioLevel * 0.24;

  return (
    <div className={`nova-stage ${isThinking ? 'is-thinking' : ''} ${isSpeaking ? 'is-speaking' : ''}`}>
      <div className="nova-stage-bg-glow" />

      <div className="nova-stage-top">
        <div className="nova-stage-badge">
          <Sparkles size={12} />
          <span>STARR NOVA</span>
        </div>
        <div className="nova-stage-controls">
          <div className="nova-pose-dots" role="tablist" aria-label="Nova poses">
            {POSE_ORDER.map((p) => (
              <button
                key={p}
                className={`pose-dot ${pose === p ? 'active' : ''}`}
                onClick={() => onChangePose(p)}
                title={`Pose: ${POSE_META[p].label}`}
              />
            ))}
          </div>
          <button
            className="icon-btn"
            onClick={() => (isSpeaking ? onStopSpeech() : onSpeakGreeting(meta.greeting))}
            title={isSpeaking ? 'Stop speaking' : 'Play Nova Fish Audio greeting'}
          >
            {isSpeaking ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button className="icon-btn" onClick={() => setCompact(true)} title="Collapse Nova Stage">
            <ChevronUp size={14} />
          </button>
        </div>
      </div>

      <div className="nova-stage-body">
        <button
          className="nova-portrait-wrap"
          onClick={cyclePose}
          title="Click Nova to switch expressions!"
        >
          <div
            className="nova-aura-ring"
            style={{
              transform: `scale(${isSpeaking ? ringScale : 1})`,
              opacity: isSpeaking ? 0.55 + audioLevel * 0.45 : isThinking ? 0.45 : 0.2,
            }}
          />
          <img
            key={pose}
            src={meta.src}
            alt={`Gingerbread Starr Nova - ${meta.label}`}
            className="nova-portrait-img"
            draggable={false}
          />
        </button>

        <div className="nova-stage-meta">
          <div className="nova-title-row">
            <strong>Gingerbread Starr Nova</strong>
            <span className={`nova-state-pill ${isThinking ? 'thinking' : isSpeaking ? 'speaking' : ''}`}>
              {isThinking ? 'Baking...' : isSpeaking ? 'Voice Live' : meta.label}
            </span>
          </div>
          <p className="nova-status-text">{statusLine || meta.mood}</p>

          <div className="nova-eq-bars" aria-hidden="true">
            {[0.45, 0.9, 0.65, 1.0, 0.72, 0.85, 0.5, 0.95, 0.6].map((mult, i) => {
              const h = isSpeaking
                ? Math.max(4, Math.round(4 + audioLevel * mult * 18))
                : isThinking
                ? 6 + ((i * 3) % 8)
                : 3;
              return <span key={i} className="eq-bar" style={{ height: `${h}px` }} />;
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
