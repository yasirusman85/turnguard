import { loadEngine, initialState, policy } from "./engine.js";

const $ = (id) => document.getElementById(id);
const step = await loadEngine(await (await fetch("./turnguard.wasm")).arrayBuffer());

let state = initialState();
let recognition = null;
let listening = false;
// Chrome can drop `onend` for an utterance that nothing references.
let utterance = null;

function line(kind, text) {
  const item = document.createElement("li");
  item.className = kind;
  item.textContent = text;
  $("log").append(item);
  item.scrollIntoView({ block: "nearest" });
}

function send(event) {
  const result = step(state, policy($("guard").checked), event);
  state = result.state;
  for (const command of result.commands) run(command, event);
}

function run(command, event) {
  switch (command.kind) {
    case "speak":
      line("agent", command.text);
      speak(command.text, command.gen);
      break;
    case "stop":
      speechSynthesis.cancel();
      break;
    case "heard":
      line("note", `interrupted; caller heard: "${command.text}"`);
      break;
    case "commit":
      line("commit", `BOOKED: ${command.text}`);
      $("booking").textContent = command.text;
      break;
    case "ignored":
      if (event.kind === "final") line("note", `ignored (${command.text})`);
      break;
    case "dropped":
      line("note", `dropped (${command.text})`);
      break;
  }
}

function speak(text, gen) {
  speechSynthesis.cancel();
  utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.onboundary = (e) => send({ kind: "progress", gen, at: e.charIndex });
  utterance.onend = () => send({ kind: "done", gen });
  speechSynthesis.speak(utterance);
}

function userSays(text) {
  line("caller", text);
  send({ kind: "partial", text });
  send({ kind: "final", text });
}

function startListening() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    line("note", "This browser has no speech recognition. Use Chrome or Edge, or type below.");
    return;
  }
  recognition = new Recognition();
  recognition.lang = "en-US";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const text = e.results[i][0].transcript.trim();
      if (!text) continue;
      if (e.results[i].isFinal) {
        line("caller", text);
        send({ kind: "final", text });
      } else {
        send({ kind: "partial", text });
      }
    }
  };
  recognition.onerror = (e) => {
    if (e.error === "not-allowed") setListening(false);
    if (e.error !== "no-speech") line("note", `microphone: ${e.error}`);
  };
  recognition.onend = () => listening && recognition.start();
  recognition.start();
  setListening(true);
}

function setListening(on) {
  listening = on;
  $("mic").textContent = on ? "Stop microphone" : "Start microphone";
  if (!on) recognition?.stop();
}

function reset() {
  speechSynthesis.cancel();
  state = initialState();
  $("log").replaceChildren();
  $("booking").textContent = "nothing yet";
}

$("mic").onclick = () => (listening ? setListening(false) : startListening());
$("reset").onclick = reset;
$("guard").onchange = reset;
$("typed").onsubmit = (e) => {
  e.preventDefault();
  const text = $("text").value.trim();
  if (text) userSays(text);
  $("text").value = "";
};
document.body.dataset.ready = "true";
