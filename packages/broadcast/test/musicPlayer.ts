import { vi } from "vitest";
export class Player {
  currentTime = 0;
  state = "running";
  destination = {};
  param = {
    value: 0,
    setTargetAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
  gain = { gain: this.param, connect: vi.fn(), disconnect: vi.fn() };
  source = {
    loop: false,
    start: vi.fn(),
    stop: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    buffer: null as AudioBuffer | null,
  };
  createGain = () => this.gain;
  createBufferSource = () => this.source;
  createBuffer = vi.fn((channels: number, length: number, sampleRate: number) => {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return {
      duration: length / sampleRate,
      numberOfChannels: channels,
      length,
      sampleRate,
      getChannelData: (channel: number) => data[channel],
    };
  });
  suspend = vi.fn(async () => {
    this.state = "suspended";
  });
  resume = vi.fn(async () => {
    this.state = "running";
  });
  close = vi.fn(async () => {
    this.state = "closed";
  });
}
