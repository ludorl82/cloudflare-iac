// The cloud relief: only when qwen4 does not answer, never without its key,
// never past the day's ceiling, and always said to the visitor.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { buildSystem, cloudBudget } from "./index.js";

const ctx = { waitUntil() {} };
const grounding = { site: "Le site.", quips: ["Uptime : oui."], quipsEn: ["Uptime: yes."] };
function kv(initial = {}) {
  const store = new Map(Object.entries(initial));
  return { store, async get(k) { return store.get(k) ?? null; }, async put(k, v) { store.set(k, v); }, async list() { return { keys: [] }; } };
}
const say = (text) => new Response(JSON.stringify({ choices: [{ message: { content: text } }] }));

/** qwen4 answers or not; the cloud gives its answers in order. */
async function chat(env, { local, cloud = [] }, question = "Qui es-tu, et que fais-tu ici ?") {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = new URL(String(url));
    if (u.pathname === "/bob-grounding.json") return new Response(JSON.stringify(grounding));
    if (u.pathname === "/engines/haiku-site/chat/completions") {
      calls.push(init);
      const next = cloud.shift();
      return next === undefined ? new Response("down", { status: 503 }) : say(next);
    }
    if (u.pathname === "/v1/chat/completions" && local) return init.body === "{}" ? new Response("", { status: 400 }) : say(local);
    return new Response("down", { status: 503 });
  };
  try {
    const res = await worker.fetch(new Request("https://labodeludo.dev/api/bob/chat", { method: "POST", body: JSON.stringify({ messages: [{ role: "user", content: question }] }) }), env, ctx);
    return { calls, data: await res.json() };
  } finally {
    globalThis.fetch = real;
  }
}
const day = () => `cloud:${new Date().toISOString().slice(0, 10)}`;
const FR = "Je suis le robot du labo de Ludo, et je réponds aux questions sur les articles du site.";

// First: once qwen4 is found absent, it is left alone for a minute.
test("qwen4 there: the cloud is not asked", async () => {
  const { calls, data } = await chat({ LITELLM_KEY: "k", BOB_QUESTIONS: kv() }, { local: FR, cloud: ["non"] });
  assert.equal(data.source, "local");
  assert.equal(data.localNote, undefined);
  assert.equal(calls.length, 0);
});

test("qwen4 absent: the cloud answers, and the visitor is told", async () => {
  const store = kv();
  const { calls, data } = await chat({ LITELLM_KEY: "k", BOB_QUESTIONS: store }, { cloud: [FR] });
  assert.equal(data.reply, FR);
  assert.equal(data.source, "cloud");
  assert.match(data.localNote, /Haiku.*nuage/);
  assert.equal(calls[0].headers.authorization, "Bearer k");
  const body = JSON.parse(calls[0].body);
  assert.equal(body.model, undefined);
  assert.equal(body.reasoning_effort, "none");
  assert.match(body.messages[0].content, /sort donc du labo/);
  assert.equal(store.store.get(day()), "1");
});

test("no key, no store, or past the ceiling: an away line, nothing sent", async () => {
  for (const env of [{ BOB_QUESTIONS: kv() }, { LITELLM_KEY: "k" }, { LITELLM_KEY: "k", BOB_QUESTIONS: kv({ [day()]: "300" }) }]) {
    const { calls, data } = await chat(env, { cloud: [FR] });
    assert.equal(data.source, "quip");
    assert.equal(calls.length, 0);
  }
});

test("the cloud down: an away line", async () => {
  assert.equal((await chat({ LITELLM_KEY: "k", BOB_QUESTIONS: kv() }, {})).data.source, "quip");
});

test("the wrong language: one retry, counted", async () => {
  const store = kv();
  const { calls, data } = await chat({ LITELLM_KEY: "k", BOB_QUESTIONS: store }, { cloud: [FR, "I am the robot of the lab, and I answer the questions about the articles."] }, "Who are you and what do you do here on this site?");
  assert.equal(calls.length, 2);
  assert.match(data.reply, /^I am the robot/);
  assert.match(data.localNote, /cloud/);
  assert.equal(store.store.get(day()), "2");
});

test("a store that fails is a no", async () => {
  assert.equal(await cloudBudget({ get() { throw new Error("down"); } }), false);
});

test("the prompt names the model that answers", () => {
  assert.match(buildSystem(grounding), /en ce moment, c'est qwen4/);
  assert.doesNotMatch(buildSystem(grounding, true), /en ce moment, c'est qwen4/);
});
