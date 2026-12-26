import * as THREE from "three";

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
};

const finalize = (c: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** Asphalt with painted markings. The texture spans the full road width and 12 m of length. */
export function roadTexture(kind: "oneway" | "twoway" | "race") {
  const [c, g] = canvas(512, 512);
  g.fillStyle = "#3b3d42";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 40 + Math.random() * 50;
    g.fillStyle = `rgba(${v},${v},${v + 4},0.55)`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // darker tyre tracks in each lane
  g.fillStyle = "rgba(12,12,14,0.16)";
  for (const lane of [0.125, 0.375, 0.625, 0.875]) for (const o of [-22, 22]) g.fillRect(lane * 512 + o - 9, 0, 18, 512);
  const line = (x: number, w: number, color: string, dash = false) => {
    g.fillStyle = color;
    if (dash) g.fillRect(x - w / 2, 0, w, 200);
    else g.fillRect(x - w / 2, 0, w, 512);
  };
  line(14, 7, "#e8e8e4");
  line(498, 7, "#e8e8e4");
  if (kind === "oneway") for (const x of [132, 256, 380]) line(x, 6, "#e8e8e4", true);
  else if (kind === "twoway") {
    line(250, 5, "#f2b807");
    line(262, 5, "#f2b807");
    line(132, 6, "#e8e8e4", true);
    line(380, 6, "#e8e8e4", true);
  } else line(256, 5, "rgba(230,230,230,0.5)", true);
  return finalize(c);
}

export function windowTextures() {
  const [c, g] = canvas(128, 128);
  const [e, eg] = canvas(128, 128);
  g.fillStyle = "#c9c4bd";
  g.fillRect(0, 0, 128, 128);
  eg.fillStyle = "#000";
  eg.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      g.fillStyle = "#24364c";
      g.fillRect(x * 32 + 5, y * 32 + 7, 22, 19);
      if (Math.random() < 0.42) {
        eg.fillStyle = Math.random() < 0.7 ? "#ffcf7a" : "#bfe0ff";
        eg.fillRect(x * 32 + 5, y * 32 + 7, 22, 19);
      }
    }
  return { map: finalize(c), emissive: finalize(e) };
}

export function signTexture(lines: [string, string]) {
  const [c, g] = canvas(512, 192);
  g.fillStyle = "#0f6b3e";
  g.fillRect(0, 0, 512, 192);
  g.strokeStyle = "#fff";
  g.lineWidth = 8;
  g.strokeRect(10, 10, 492, 172);
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.font = "bold 58px Arial";
  g.fillText(lines[0], 256, 84);
  g.font = "bold 46px Arial";
  g.fillText(lines[1], 256, 150);
  return finalize(c);
}

export function bannerTexture(text: string) {
  const [c, g] = canvas(1024, 128);
  g.fillStyle = "#0b0d12";
  g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 4; j++)
      if ((i + j) % 2 === 0) {
        g.fillStyle = "#fff";
        g.fillRect(i * 32, j * 32, 32, 32);
        g.fillRect(1024 - 256 + i * 32, j * 32, 32, 32);
      }
  g.fillStyle = "#ff3b30";
  g.font = "italic 900 72px Arial";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 512, 68);
  return finalize(c);
}

export function waterTexture() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = "#1a6f96";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    g.strokeStyle = `rgba(${150 + Math.random() * 100},220,240,${0.08 + Math.random() * 0.2})`;
    g.lineWidth = 1 + Math.random() * 2;
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 8, y - 4, x + 18 + Math.random() * 10, y);
    g.stroke();
  }
  return finalize(c);
}
