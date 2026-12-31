// A trial, never for a pull request: the tests believe that today is 29 December 2027, 17:30. Timers run as usual.
process.env.TZ = 'America/Los_Angeles';
const days = (new Date(2027, 11, 29, 17, 30).getTime() - Date.now()) / 86_400_000;
if (!globalThis.__clockAhead) {
  globalThis.__clockAhead = days;
  const Real = Date, atStart = Real.now, now = () => atStart() + days * 86_400_000;
  Real.now = now; // a plain property: a test that sets its own time gets exactly that time
  const Shifted = new Proxy(Real, {
    apply: () => new Real(now()).toString(),
    construct: (target, args, as) => Reflect.construct(target, args.length ? args : [now()], as === Shifted ? target : as),
  });
  Real.prototype.constructor = Shifted;
  globalThis.Date = Shifted;
  // Every Node program a test starts with this environment.
  const self = `--import=${import.meta.url}`;
  if (!(process.env.NODE_OPTIONS ?? '').includes(self)) process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} ${self}`.trim();
}
