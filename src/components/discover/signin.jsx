// /signin — one quiet door for every account, like Google's or Gmail's sign-in (the owner, 7.12: "it should be at the
// entrance when you open a Studio, like signing in to Google… a 'sign in' at the top, in Hebrew too, then the option
// to use a passkey"). Two accounts live behind it, each with its own real door:
//   · the Studio (creators): e-mail and password, Supabase Auth → /studio?auth=login | signup;
//   · the radar subscription: a passkey (fingerprint, face or the device code), Radar V2's WebAuthn, whose keys are
//     bound to the sign-in address (src/lib/siteHosts.js SIGNIN_ORIGIN, frozen until 29.12) → SIGNIN_ORIGIN/v2-account.
// Nothing is signed in on this page itself. An in-app browser (Instagram, Facebook, TikTok) cannot open a passkey, so
// the page says how to open the site in the phone's own browser before the visitor presses it.
import React, { useEffect, useState } from "react";
import { KeyRound, Mail, UserPlus, ExternalLink } from "lucide-react";
import { SIGNIN_ORIGIN } from "../../lib/siteHosts.js";
import { useL } from "./kit";
import { STUDIO_LOGIN, STUDIO_SIGNUP } from "./PublicShell";

export const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Line\/|Snapchat|Pinterest/i;

export function SignInPage() {
  const { L } = useL();
  const [inApp, setInApp] = useState(false);
  useEffect(() => { if (typeof navigator !== "undefined") setInApp(IN_APP.test(navigator.userAgent || "")); }, []);
  const passkeyHref = `${SIGNIN_ORIGIN}/v2-account`;
  return (
    <section className="lx-wrap lx-signin" aria-labelledby="lx-signin-h">
      <div className="lx-signin-card">
        <p className="lx-signin-mark" dir="ltr"><span className="lx-signin-ll">LL</span>LIKELINK</p>
        <h1 id="lx-signin-h" className="lx-signin-h">{L("כניסה או הרשמה", "Sign in or sign up")}</h1>
        <p className="lx-signin-sub">{L("לסטודיו של היוצרים, או למנוי הרדאר. הקנייה באתר פתוחה לכולם גם בלי חשבון.", "To the creators' Studio or the radar subscription. Shopping is open to everyone, account or none.")}</p>

        <a className="lx-signin-btn is-main" href={STUDIO_LOGIN} data-tip={L("כניסה לסטודיו עם המייל והסיסמה שלך", "Sign in to the Studio with your e-mail and password")}>
          <Mail size={19} aria-hidden="true" /> {L("כניסה עם מייל", "Sign in with e-mail")}
        </a>
        <a className="lx-signin-btn" href={STUDIO_SIGNUP} data-tip={L("פתיחת סטודיו חדש בחינם: שם, מייל וסיסמה", "Open a new Studio for free: name, e-mail and password")}>
          <UserPlus size={19} aria-hidden="true" /> {L("פתיחת חשבון חדש", "Create an account")}
        </a>

        <div className="lx-signin-or" role="separator"><span>{L("או", "or")}</span></div>

        <a className="lx-signin-btn" href={passkeyHref} data-tip={L("טביעת אצבע, זיהוי פנים או קוד המכשיר. המפתח נשמר במכשיר שלך, ב־Google או ב־iCloud", "Fingerprint, face or the device code. The key stays on your device, in Google or iCloud")}>
          <KeyRound size={19} aria-hidden="true" /> {L("כניסה עם מפתח גישה (Passkey)", "Sign in with a passkey")}
        </a>
        <p className="lx-signin-fine">{L("למנוי הרדאר. בלי סיסמה: המפתח נשמר במנהל הסיסמאות של Google או של iCloud, ונפתח בטביעת אצבע או בזיהוי פנים.", "For the radar subscription. No password: the key lives in Google's or iCloud's password manager and opens with your fingerprint or face.")}</p>

        {inApp ? (
          <p className="lx-signin-note" role="note">
            <ExternalLink size={16} aria-hidden="true" />{" "}
            {L("פתחת מתוך אפליקציה (כמו אינסטגרם). מפתח גישה נפתח רק בדפדפן של הטלפון: לוחצים על ⋯ למעלה ובוחרים ״פתיחה בדפדפן״.", "You opened this inside an app (like Instagram). A passkey opens only in the phone's own browser: tap ⋯ at the top and choose “Open in browser”.")}
          </p>
        ) : null}
      </div>
    </section>
  );
}
