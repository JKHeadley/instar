// A trial, never for a pull request: the tests believe that today is 14 days later. Timers run as usual.
const days = 14;
if (!globalThis.__clockAhead) {
  globalThis.__clockAhead = days;
  const Real = Date, now = () => Real.now() + days * 86_400_000;
  const Shifted = new Proxy(Real, {
    apply: () => new Real(now()).toString(),
    construct: (target, args, as) => Reflect.construct(target, args.length ? args : [now()], as === Shifted ? target : as),
    get: (target, key) => (key === 'now' ? now : Reflect.get(target, key)),
  });
  Real.prototype.constructor = Shifted;
  globalThis.Date = Shifted;
  // Every Node program a test starts with this environment.
  const self = `--import=${import.meta.url}`;
  if (!(process.env.NODE_OPTIONS ?? '').includes(self)) process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} ${self}`.trim();
}
