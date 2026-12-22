/**
 * Gera as imagens do README (docs/screenshots) usando o Chrome headless.
 *
 * Uso: node scripts/capture-screenshots.mjs
 *
 * Requer o sistema rodando (web em :3000 e API em :4000) e o seed de
 * demonstração aplicado, para que os gráficos tenham dados reais.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME =
  process.env.CHROME_PATH ??
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const DEVTOOLS_PORT = 9333;
const BASE_URL = process.env.APP_URL ?? "http://localhost:3000";
const API_URL = process.env.API_URL ?? "http://localhost:4000/api";
const OUT_DIR = path.resolve("docs/screenshots");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForDevTools() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${DEVTOOLS_PORT}/json/version`);
      if (response.ok) return response.json();
    } catch {
      // ainda subindo
    }
    await sleep(250);
  }
  throw new Error("Chrome DevTools não respondeu.");
}

class Cdp {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async open() {
    await new Promise((resolve, reject) => {
      this.socket.addEventListener("open", resolve, { once: true });
      this.socket.addEventListener("error", reject, { once: true });
    });
    this.socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(JSON.stringify(message.error)));
        else resolve(message.result);
        return;
      }
      if (message.method) {
        for (const handler of this.listeners.get(message.method) ?? []) {
          handler(message.params);
        }
      }
    });
  }

  send(method, params = {}) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  once(method, timeout = 20000) {
    return new Promise((resolve, reject) => {
      const handler = (params) => {
        clearTimeout(timer);
        this.listeners.set(
          method,
          (this.listeners.get(method) ?? []).filter((item) => item !== handler),
        );
        resolve(params);
      };
      const timer = setTimeout(() => reject(new Error(`timeout em ${method}`)), timeout);
      this.listeners.set(method, [...(this.listeners.get(method) ?? []), handler]);
    });
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "anpdv-shots-"));
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--no-first-run",
      "--no-default-browser-check",
      `--remote-debugging-port=${DEVTOOLS_PORT}`,
      `--user-data-dir=${profile}`,
      "--window-size=1440,900",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  try {
    await waitForDevTools();
    const targets = await (
      await fetch(`http://127.0.0.1:${DEVTOOLS_PORT}/json/list`)
    ).json();
    const target = targets.find((item) => item.type === "page");
    if (!target) throw new Error("Nenhuma aba disponível no Chrome.");

    const cdp = new Cdp(target.webSocketDebuggerUrl);
    await cdp.open();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });

    async function evaluate(expression) {
      const result = await cdp.send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.text ?? "erro na avaliação");
      }
      return result.result?.value;
    }

    async function goto(url, wait = 2200) {
      const loaded = cdp.once("Page.loadEventFired").catch(() => undefined);
      await cdp.send("Page.navigate", { url });
      await loaded;
      await sleep(wait);
    }

    async function shot(name) {
      const { data } = await cdp.send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: true,
      });
      const file = path.join(OUT_DIR, name);
      fs.writeFileSync(file, Buffer.from(data, "base64"));
      console.log(`✔ ${name}`);
    }

    // 1) Tela de login (sem sessão)
    await goto(`${BASE_URL}/login`);
    await shot("00-login.png");

    // 2) Sessão de demonstração
    const logged = await evaluate(`(async () => {
      const response = await fetch('${API_URL}/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          companySlug: 'mercado-demo',
          email: 'vendedor@demo.com',
          password: 'vendedor123',
        }),
      });
      const payload = await response.json();
      if (!payload?.data?.accessToken) return false;
      localStorage.setItem('anpdv_access_token', payload.data.accessToken);
      return true;
    })()`);
    if (!logged) throw new Error("Não foi possível iniciar a sessão de demonstração.");

    // 3) Dashboard com gráficos
    await goto(`${BASE_URL}/`, 3200);
    await shot("01-dashboard.png");

    // 4) PDV com itens no carrinho
    await goto(`${BASE_URL}/pdv`);
    await evaluate(`(() => {
      const input = document.querySelector('input[aria-label="Código do produto ou quantidade*código"]');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, '3*7891000100010');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      return true;
    })()`);
    await sleep(1400);
    await shot("02-pdv.png");

    // 5) Clientes
    await goto(`${BASE_URL}/clientes`);
    await shot("03-clientes.png");

    // 6) Contas a prazo
    await goto(`${BASE_URL}/contas-a-prazo`);
    await shot("04-contas-a-prazo.png");

    // 7) Histórico de vendas
    await goto(`${BASE_URL}/vendas`);
    await shot("05-vendas.png");

    // 8) Estoque
    await goto(`${BASE_URL}/estoque`);
    await shot("06-estoque.png");

    console.log(`\nImagens salvas em ${OUT_DIR}`);
  } finally {
    chrome.kill();
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // O perfil temporário pode estar travado pelo Chrome; o SO limpa depois.
    }
  }
}

main().catch((error) => {
  console.error("Falha ao capturar as telas:", error);
  process.exitCode = 1;
});
