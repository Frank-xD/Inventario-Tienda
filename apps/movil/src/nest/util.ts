/** node:util → solo promisify (lo usa auth.service con scrypt). */
type ConCallback = (...args: unknown[]) => void;
export function promisify(fn: ConCallback) {
  return (...args: unknown[]) =>
    new Promise((resolve, reject) =>
      fn(...args, (err: unknown, valor: unknown) => (err ? reject(err) : resolve(valor))),
    );
}
