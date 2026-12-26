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
    size: 8041,
    executable: false,
    sha256: "6cfd6834d01bf5ead948df79c9712e905f4bec7c377c215bd81190a3c8c0b0b0",
  }),
  Object.freeze({
    path: "skills/autoconference/SKILL.md",
    size: 7953,
    executable: false,
    sha256: "8f9568a4de0679bc3d5248a380f17ad65ec0f27a856d2632a353aa65bcceb27c",
  }),
  Object.freeze({
    path: "skills/wikify/SKILL.md",
    size: 9896,
    executable: false,
    sha256: "9e6a444978869c0454130efe09ef4cdac04c75ae300b2abf0f0c41fed32964a8",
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
    size: 3439,
    executable: false,
    sha256: "41eda4225809409d29aa430a591daf30dd67785de3e62b3ac6ad2806d3c1ed3d",
  }),
]);

export function canonicalRuntimeTreeSha256(files) {
  const rows = [...files]
    .sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0)
    .map(({ path, size, mode, sha256 }) => `${JSON.stringify([path, size, sha256, (mode & 0o111) !== 0])}\n`)
    .join("");
  return createHash("sha256").update(rows).digest("hex");
}
