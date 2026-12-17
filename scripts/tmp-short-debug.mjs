import { createSession, sleep } from "./cdp-lib.mjs";
const s = await createSession();
await s.goto("http://127.0.0.1:5179/s/TESTCODE"); await sleep(1800);
console.log("url", await s.evaluate("location.href"));
console.log("root", await s.evaluate("document.getElementById('root')?.innerHTML.slice(0,300)"));
console.log("bodylen", await s.evaluate("document.body.innerText.length"));
console.log("errors", await s.consoleErrors());
s.close(); process.exit(0);

