import { createHash } from "node:crypto";

export const CANONICAL_RUNTIME_COMMITMENTS = Object.freeze(new Map([
  ["autoresearch", Object.freeze({
    commit: "58a65afc174cd8c2fa162bb0d1953b0a88e5d419",
    root: "vendor/autoresearch",
    fileCount: 28,
    treeSha256: "194d6fff2cb728818da6dbdd980a8bd1bff8287113123c17ce69f39b0c1d59a2",
  })],
  ["autoconference", Object.freeze({
    commit: "58a65afc174cd8c2fa162bb0d1953b0a88e5d419",
    root: "vendor/autoconference",
    fileCount: 29,
    treeSha256: "73340b0a17eafaa0b10c0a41adb73937119781ec7c9062d68cb98d86034b719b",
  })],
  ["wikify", Object.freeze({
    commit: "dfe8f8bc372c3bc153dd57697f4a36f366a63e74",
    root: "vendor/llm-wikify",
    fileCount: 12,
    treeSha256: "560a06f32a7628e35ff4d76143361089afebf5260cd70415f1dbbe3de50d76bb",
  })],
]));

export const CANONICAL_RUNTIME_ADAPTER_COMMITMENTS = Object.freeze([
  Object.freeze({
    path: "skills/autoresearch/SKILL.md",
    size: 7841,
    executable: false,
    sha256: "0c03c995e55ae910a2d9ecdcd4e211036fc9cd2cee85be02f633f2f5d3c3b275",
  }),
  Object.freeze({
    path: "skills/autoconference/SKILL.md",
    size: 7960,
    executable: false,
    sha256: "eb08cc41dae01c98f5334cf5c195a98bd3d4b84995c6a3391c0907ed2b37a12e",
  }),
  Object.freeze({
    path: "skills/wikify/SKILL.md",
    size: 9916,
    executable: false,
    sha256: "e4c25ee70496a45d261343bd92f8425382c3b6dfc274e5c9022fd4983b4c1719",
  }),
  Object.freeze({
    path: "commands/autoresearch.md",
    size: 2401,
    executable: false,
    sha256: "2cd0da5ad13ffc699c48f666b64fe343828e25de22d6c005df99bcd9d4c81945",
  }),
  Object.freeze({
    path: "commands/autoconference.md",
    size: 2063,
    executable: false,
    sha256: "3f6fc996b7933eb5be7d60f80dea5b187c70cc8a0d2f09258924848a5d6b452c",
  }),
  Object.freeze({
    path: "commands/wikify.md",
    size: 3446,
    executable: false,
    sha256: "377b89d3cff3f756281227d569c909b30033129f71f759657eb4d49ac15b9555",
  }),
]);

export function canonicalRuntimeTreeSha256(files) {
  const rows = [...files]
    .sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0)
    .map(({ path, size, mode, sha256 }) => `${JSON.stringify([path, size, sha256, (mode & 0o111) !== 0])}\n`)
    .join("");
  return createHash("sha256").update(rows).digest("hex");
}
