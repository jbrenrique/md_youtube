/* Corre después de npm install: baja la voz en español (79 MB), que no se guarda
   en el repositorio. Es "claude" de Piper, es_MX, con licencia Apache 2.0. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";

const NAME = "vits-piper-es_MX-claude-high";
const URL_ = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${NAME}.tar.bz2`;
const SHA256 = "ec33fb689c248fe64810aab564cba97babf0f506672cfd404928d46e751a4721";

process.chdir(new URL("..", import.meta.url).pathname);
if (!existsSync("voz/tokens.txt")) {
  const r = await fetch(URL_);
  if (!r.ok) throw new Error(`No se pudo bajar la voz: ${r.status}`);
  const file = Buffer.from(await r.arrayBuffer());
  if (createHash("sha256").update(file).digest("hex") !== SHA256) throw new Error("La voz descargada no es la esperada");
  rmSync("voz.tmp", { recursive: true, force: true });
  mkdirSync("voz.tmp");
  writeFileSync("voz.tmp/a.tar.bz2", file);
  execFileSync("tar", ["-xjf", "a.tar.bz2"], { cwd: "voz.tmp", stdio: "inherit" });
  rmSync("voz", { recursive: true, force: true });
  renameSync(`voz.tmp/${NAME}`, "voz");
  rmSync("voz.tmp", { recursive: true });
  console.log("Voz lista");
}
