// Talks to the worker that does the heavy work. Each request gets its own answer.
const ENDS = { file: 'read', guess: 'guess', choose: 'book', layOut: 'book', recolor: 'recolor', paint: 'page', make: 'done', fingerprint: 'fingerprint' };

export class Engine {
  constructor() { this.waiting = new Map(); this.n = 0; }

  /** Opens a chat file. A fresh worker each time, so memory from the last chat is given back. */
  async open(file) {
    this.close();
    const w = this.worker = new Worker(new URL('../core/worker.js', import.meta.url), { type: 'module' });
    await new Promise((ok, no) => {
      w.onmessage = ok; // the first message says it is ready
      w.onerror = () => no(new Error('This browser could not start the book maker. Please update it, or try Chrome or Safari.'));
    });
    w.onmessage = ({ data }) => {
      const job = this.waiting.get(data.id); if (!job) return;
      if (data.step === 'error') { this.waiting.delete(data.id); job.no(Object.assign(new Error(data.message), { code: data.code })); }
      else if (data.step === job.end) { this.waiting.delete(data.id); job.ok(data); }
      else job.onStep?.(data);
    };
    w.onerror = () => this.fail('The book maker stopped. Your phone may have run out of memory. Close other apps and try again, or choose fewer dates.');
    return (await this.ask('file', file)).chat;
  }
  ask(kind, data, onStep) {
    return new Promise((ok, no) => { const id = ++this.n; this.waiting.set(id, { ok, no, onStep, end: ENDS[kind] }); this.worker.postMessage({ [kind]: data, id }); });
  }
  fail(message) { for (const j of this.waiting.values()) j.no(new Error(message)); this.waiting.clear(); }
  close() { this.worker?.terminate(); this.worker = null; this.waiting.clear(); }
}
