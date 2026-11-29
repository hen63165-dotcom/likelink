// 🏛️ /admin — the gate of the command room (the owner, 29.11). To everyone it is the site's own
// "page not found". The server decides who the owner is (/api/v2/admin/hello); the room's
// code is a separate chunk loaded only after the server said yes. On her first device her Studio
// session lets her register one passkey (Face ID / Touch ID / Windows Hello); from then on the passkey
// alone opens the room, also from the search field's autofill on this 404 page. 15 minutes without
// activity ends the session (the server's cookie and this page's own timer).
import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { getSessionToken } from "../../lib/auth.js";
import { api, conditionalAvailable, createPasskey, passkeysSupported, usePasskey } from "../../lib/v2/passkey.js";

const PublicSite = lazy(() => import("../discover/PublicSite"));
const CommandRoom = lazy(() => import("./CommandRoom"));

const go = (to) => {
  window.history.pushState({}, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
};

function Card({ title, children }) {
  return (
    <div dir="rtl" className="min-h-screen bg-neutral-950 text-white flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/5 p-6 text-center space-y-4">
        <h1 className="text-xl font-bold">{title}</h1>
        {children}
      </div>
    </div>
  );
}

export default function AdminGate({ navigate }) {
  const [state, setState] = useState({ step: "checking" });
  const abortRef = useRef(null);

  const check = useCallback(async () => {
    const token = await getSessionToken().catch(() => null);
    const r = await api("/admin/hello", { token });
    if (r.status === 200 && r.data?.session) return setState({ step: "room" });
    if (r.status === 200 && r.data?.owner) return setState({ step: r.data.registered ? "login" : "register", token });
    setState({ step: "hidden" });
  }, []);

  useEffect(() => { check(); }, [check]);

  // On the 404 page the browser may offer her passkey from the search field's autofill; nothing shows otherwise.
  useEffect(() => {
    if (state.step !== "hidden") return undefined;
    let stop = false;
    (async () => {
      if (!(await conditionalAvailable())) return;
      for (let i = 0; i < 40 && !stop && !document.getElementById("lx-header-q"); i++) await new Promise((r) => setTimeout(r, 100));
      const field = document.getElementById("lx-header-q");
      if (!field || stop) return;
      field.setAttribute("autocomplete", "username webauthn");
      const o = await api("/auth/login/options", { method: "POST", body: {} });
      if (o.status !== 200 || stop) return;
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const credential = await usePasskey(o.data.publicKey, { conditional: true, signal: ctrl.signal });
        const r = await api("/admin/login", { method: "POST", body: { challengeId: o.data.challengeId, credential } });
        if (r.status === 200) setState({ step: "room" });
      } catch { /* dismissed or not hers: the page stays what it is */ }
    })();
    return () => { stop = true; abortRef.current?.abort(); };
  }, [state.step]);

  const register = async () => {
    setState((s) => ({ ...s, busy: true, error: null }));
    try {
      const o = await api("/admin/register/options", { method: "POST", body: {}, token: state.token });
      if (o.status !== 200) throw new Error(String(o.status));
      const credential = await createPasskey(o.data.publicKey);
      const r = await api("/admin/register/verify", { method: "POST", body: { challengeId: o.data.challengeId, credential }, token: state.token });
      if (r.status !== 200) throw new Error(String(r.status));
      setState({ step: "room" });
    } catch {
      setState((s) => ({ ...s, busy: false, error: "הרישום לא הושלם. אפשר לנסות שוב." }));
    }
  };
  const login = async () => {
    setState((s) => ({ ...s, busy: true, error: null }));
    try {
      const o = await api("/admin/login/options", { method: "POST", body: {}, token: state.token });
      if (o.status !== 200) throw new Error(String(o.status));
      const credential = await usePasskey(o.data.publicKey);
      const r = await api("/admin/login", { method: "POST", body: { challengeId: o.data.challengeId, credential } });
      if (r.status !== 200) throw new Error(String(r.status));
      setState({ step: "room" });
    } catch {
      setState((s) => ({ ...s, busy: false, error: "הכניסה לא הושלמה. אפשר לנסות שוב." }));
    }
  };

  if (state.step === "checking") return <div className="min-h-[60vh]" aria-busy="true" />;
  if (state.step === "hidden") {
    return (
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <PublicSite route={{ type: "notFound" }} navigate={navigate || go} />
      </Suspense>
    );
  }
  if (state.step === "room") {
    return (
      <Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>
        <CommandRoom onClosed={() => setState({ step: "hidden" })} />
      </Suspense>
    );
  }
  if (!passkeysSupported()) {
    return <Card title="חדר הפיקוד"><p className="text-sm opacity-80">הדפדפן הזה לא תומך במפתחות גישה. פתחי את העמוד בדפדפן עדכני בטלפון או במחשב.</p></Card>;
  }
  return (
    <Card title="חדר הפיקוד">
      {state.step === "register" ? (
        <>
          <p className="text-sm opacity-80">המכשיר הזה יהיה המפתח היחיד לחדר. הכניסה תהיה בטביעת אצבע, בזיהוי פנים או בנעילת המכשיר.</p>
          <button type="button" disabled={state.busy} onClick={register} className="w-full rounded-xl bg-white text-black font-semibold py-3 disabled:opacity-50">רישום המכשיר הזה</button>
        </>
      ) : (
        <>
          <p className="text-sm opacity-80">הכניסה במפתח הגישה של המכשיר שנרשם.</p>
          <button type="button" disabled={state.busy} onClick={login} className="w-full rounded-xl bg-white text-black font-semibold py-3 disabled:opacity-50">כניסה עם מפתח הגישה</button>
        </>
      )}
      {state.error ? <p role="alert" className="text-sm text-red-300">{state.error}</p> : null}
    </Card>
  );
}
