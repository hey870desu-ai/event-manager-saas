"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { auth, db } from "@/lib/firebase"; 
import { onAuthStateChanged, isSignInWithEmailLink, signInWithEmailLink } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { ArrowRight, Loader2, CheckCircle2 } from "lucide-react";

// URL に使う ID（例 event-manager.app/t/ID/e/…）。会社名だけ入れれば自動で作る（2026-12-03 塙さん「組織IDで迷う」）
//   Google の決まり：4〜20字・英字で始まる・英数字とハイフン
const ID_RE = /^[a-z][a-z0-9-]{3,19}$/;
const randomId = () => "kz" + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
function autoId(name: string): string {
  const slug = name.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 20).replace(/-+$/, "");
  return ID_RE.test(slug) ? slug : randomId();
}

export default function OnboardingPage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const router = useRouter();

  // フォーム入力
  const [tenantId, setTenantId] = useState(""); // 自分で決めたときだけ入る。空なら会社名から自動で作る
  const [name, setName] = useState("");
  const [err, setErr] = useState("");

  // メールリンクからの認証完了 & ログイン確認
  useEffect(() => {
    // メールリンク経由で来た場合、先にサインインを完了させる
    const completeEmailLinkSignIn = async () => {
      if (isSignInWithEmailLink(auth, window.location.href)) {
        const savedEmail = window.localStorage.getItem('emailForSignIn');
        if (savedEmail) {
          try {
            await signInWithEmailLink(auth, savedEmail, window.location.href);
            window.localStorage.removeItem('emailForSignIn');
          } catch (e) {
            console.error("メールリンク認証に失敗:", e);
          }
        }
      }
    };
    completeEmailLinkSignIn();

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        // メールリンク認証の処理中かもしれないので少し待つ
        if (isSignInWithEmailLink(auth, window.location.href)) {
          return; // 認証完了を待つ
        }
        router.push("/");
      } else {
        setUser(currentUser);
        
        // ★追加: もし既に登録済みなら、間違ってここに来ても管理画面へ飛ばす
        try {
          const adminRef = doc(db, "admin_users", currentUser.email!);
          const adminSnap = await getDoc(adminRef);
          if (adminSnap.exists()) {
             console.log("すでに会員です。管理画面へ移動します。");
             router.push("/admin"); // ★希望通り /admin へ
             return;
          }
        } catch (e) {
          console.error(e);
        }
      }
      setChecking(false);
    });
    return () => unsubscribe();
  }, [router]);

  const handleIdChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // 半角英数のみ許可
    const val = e.target.value.replace(/[^a-zA-Z0-9-]/g, "").toLowerCase();
    setTenantId(val);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !user) return;
    if (tenantId && !ID_RE.test(tenantId)) { setErr("URLに使う英字は、英字で始まる4〜20字にしてください。"); return; }
    setLoading(true); setErr("");
    try {
      // テナントの作成と自分のオーナー登録は、サーバー（/api/admin/setup-tenant）でまとめて行う
      const idToken = await user.getIdToken();
      // 自動で作った ID がもう使われていたら、作り直して3回まで試す
      for (let i = 0; i < 3; i++) {
        const id = tenantId || (i === 0 ? autoId(name) : randomId());
        const res = await fetch('/api/admin/setup-tenant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
          body: JSON.stringify({ tenantId: id, name: name.trim() }), // ownerEmail はサーバ側でトークンの本人に固定
        });
        if (res.ok) { router.push("/admin"); return; }
        if (res.status === 409 && !tenantId) continue;
        if (res.status === 409) { setErr("このURLの英字は、ほかの方が使っています。別の英字にしてください。"); setLoading(false); return; }
        throw new Error(((await res.json().catch(() => ({}))) as any).error || String(res.status));
      }
      throw new Error("id");
    } catch (error) {
      console.error(error);
      setErr("うまくいきませんでした。もう一度お試しください。");
      setLoading(false);
    }
  };

  if (checking) return <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-400"><Loader2 className="animate-spin"/></div>;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-lg">

        {/* ヘッダー */}
        <div className="text-center mb-8">
          <div className="flex justify-center items-center gap-3 mb-6">
            <img src="/icon.webp" alt="絆太郎" className="h-9 w-9 object-contain" />
            <span className="text-3xl font-black text-slate-900 tracking-tighter">絆太郎 <span className="text-lg font-medium text-slate-400">Event Manager</span></span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mb-2">あと少しで完了です！</h1>
          <p className="text-slate-500 text-sm">あなたの組織情報を入力して、イベント管理を始めましょう。</p>
        </div>

        {/* メインカード */}
        <div className="bg-white py-8 px-4 shadow-xl border border-slate-100 sm:rounded-xl sm:px-10">

          {/* ステップ表示 */}
          <div className="flex items-center justify-center gap-3 mb-8">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold">
                <CheckCircle2 size={16} />
              </div>
              <span className="text-xs font-bold text-indigo-600">アカウント作成</span>
            </div>
            <div className="w-8 h-px bg-slate-300"></div>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold">2</div>
              <span className="text-xs font-bold text-indigo-600">組織の設定</span>
            </div>
            <div className="w-8 h-px bg-slate-300"></div>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-400 flex items-center justify-center text-xs font-bold">3</div>
              <span className="text-xs font-bold text-slate-400">利用開始</span>
            </div>
          </div>

          <form onSubmit={handleRegister} className="space-y-6">
            {/* 組織名 */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">会社名 / 組織名</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="株式会社〇〇、〇〇実行委員会など"
                className="w-full border border-slate-300 rounded-xl p-4 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
                required
              />
              <p className="text-xs text-slate-400 mt-1.5 ml-1">イベントページやメールの送信者名に表示されます。後から変更も可能です。</p>
            </div>

            {/* URL に使う英字（任意・ふだんは自動） */}
            <details className="text-sm" open={!!tenantId}>
              <summary className="cursor-pointer text-slate-500">URLに使う英字を自分で決める（任意）</summary>
              <div className="mt-3">
                <input
                  type="text"
                  value={tenantId}
                  onChange={handleIdChange}
                  placeholder="例: my-company"
                  maxLength={20}
                  className="w-full border border-slate-300 rounded-xl p-3 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none font-mono"
                />
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  イベントのページのURLに入ります（event-manager.app/t/<strong className="text-indigo-600">{tenantId || "my-company"}</strong>/e/…）。<br/>
                  英字で始まる4〜20字（英数字とハイフン）。あとから変えられません。空のままなら自動で決めます。
                </p>
              </div>
            </details>

            {err && <p className="text-sm text-red-600" role="alert">{err}</p>}

            <button
              type="submit"
              disabled={loading || !name.trim()}
              className="w-full bg-slate-900 hover:bg-indigo-600 text-white font-bold py-4 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-slate-200 disabled:opacity-50 disabled:cursor-not-allowed group"
            >
              {loading ? <Loader2 className="animate-spin"/> : (
                <>
                  アカウントを作成して開始 <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform"/>
                </>
              )}
            </button>
          </form>
        </div>

        <div className="mt-6 text-center text-xs text-slate-400">
          ログイン中: {user?.email}
        </div>
      </div>
    </div>
  );
}