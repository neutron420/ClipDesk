export type AmbientSoundId = 'cafe' | 'rain' | 'night' | 'deep'

class AmbientAudioEngine {
  private ctx: AudioContext | null = null
  private gain: GainNode | null = null
  private activeNode: AudioNode | null = null
  private activeId: AmbientSoundId | null = null

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      this.ctx = new AC()
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  private buildNoiseBuffer(ctx: AudioContext, warmth: 'brown' | 'pink'): AudioBuffer {
    const sampleRate = ctx.sampleRate
    const length = sampleRate * 3
    const buffer = ctx.createBuffer(2, length, sampleRate)
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch)
      let lastOut = 0
      let b0 = 0
      let b1 = 0
      let b2 = 0
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1
        if (warmth === 'brown') {
          lastOut = (lastOut + 0.02 * white) / 1.02
          data[i] = lastOut * 2.8
        } else {
          b0 = 0.99765 * b0 + white * 0.099046
          b1 = 0.963 * b1 + white * 0.2965164
          b2 = 0.57 * b2 + white * 1.0526913
          data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.14
        }
      }
    }
    return buffer
  }

  public start(id: AmbientSoundId) {
    const ctx = this.ensureContext()
    if (!ctx) return
    this.stopImmediate()

    const source = ctx.createBufferSource()
    source.buffer = this.buildNoiseBuffer(ctx, id === 'rain' ? 'pink' : 'brown')
    source.loop = true

    const filter = ctx.createBiquadFilter()
    if (id === 'cafe') {
      filter.type = 'lowpass'
      filter.frequency.value = 520
    } else if (id === 'rain') {
      filter.type = 'bandpass'
      filter.frequency.value = 1150
      filter.Q.value = 0.65
    } else if (id === 'night') {
      filter.type = 'lowpass'
      filter.frequency.value = 340
    } else {
      filter.type = 'lowpass'
      filter.frequency.value = 210
    }

    const master = ctx.createGain()
    master.gain.setValueAtTime(0.0001, ctx.currentTime)
    master.gain.setTargetAtTime(id === 'rain' ? 0.055 : 0.09, ctx.currentTime, 0.28)

    source.connect(filter)
    filter.connect(master)
    master.connect(ctx.destination)
    source.start()

    this.activeNode = source
    this.gain = master
    this.activeId = id
  }

  public stop() {
    if (!this.ctx || !this.gain || !this.activeNode) {
      this.activeId = null
      return
    }
    const now = this.ctx.currentTime
    const prevNode = this.activeNode
    const prevGain = this.gain
    this.activeNode = null
    this.gain = null
    this.activeId = null

    try {
      prevGain.gain.setTargetAtTime(0.0001, now, 0.12)
      setTimeout(() => {
        try {
          if ('stop' in prevNode && typeof (prevNode as AudioBufferSourceNode).stop === 'function') {
            ;(prevNode as AudioBufferSourceNode).stop()
          }
          prevNode.disconnect()
          prevGain.disconnect()
        } catch {}
      }, 320)
    } catch {}
  }

  private stopImmediate() {
    if (this.activeNode) {
      try {
        if ('stop' in this.activeNode && typeof (this.activeNode as AudioBufferSourceNode).stop === 'function') {
          ;(this.activeNode as AudioBufferSourceNode).stop()
        }
        this.activeNode.disconnect()
      } catch {}
    }
    if (this.gain) {
      try {
        this.gain.disconnect()
      } catch {}
    }
    this.activeNode = null
    this.gain = null
    this.activeId = null
  }

  public get current() {
    return this.activeId
  }

  public playChime() {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const notes = [587.33, 880]
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.14)
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14)
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.14 + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.9)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.14)
      osc.stop(now + idx * 0.14 + 0.95)
    })
  }
}

export const ambientAudio = new AmbientAudioEngine()
