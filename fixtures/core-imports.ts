import { dirname, resolve, sep } from "node:path";
export function allowed(
  root: string,
  path: string,
  name: string,
  dependencies: Record<string, string>,
) {
  if (name.startsWith("."))
    return resolve(dirname(path), name).startsWith(resolve(root, "src") + sep);
  return ["react", "three", "@gumlark/blipit-components", "@gumlark/blipit-voices"].some(
    (dep) => Object.hasOwn(dependencies, dep) && (name === dep || name.startsWith(dep + "/")),
  );
}
