
"use client";

import { useState } from "react";
import { supabase } from "../lib/supabase";

export default function Home() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        setMessage("Login successful!");
        window.location.href = "/dashboard";
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
        });
        if (error) throw error;

        setMessage(
          data.session
            ? "Account created successfully!"
            : "Account created! Please check your email to confirm your account."
        );
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="h-screen overflow-hidden bg-[#dbe8d8] p-4 text-[#34292a] sm:p-6 lg:p-8">
      <div className="mx-auto grid h-full min-h-0 max-w-7xl overflow-hidden rounded-3xl border border-[#c5d4c2] bg-[#f7faf6] shadow-xl shadow-[#5e4749]/10 lg:grid-cols-2">

        {/* LEFT BRAND PANEL */}
        <section className="relative flex min-h-[380px] flex-col justify-between overflow-hidden bg-[#dbe8d8] p-6 sm:p-8 lg:min-h-0 lg:p-6">
          <div className="relative z-10">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#5e4749] text-xl font-bold text-white">
                D
              </div>
              <span className="text-xl font-bold tracking-tight text-[#5e4749]">
                DocuMind AI
              </span>
            </div>

            <div className="mt-5 max-w-lg lg:mt-6">
              <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-[#796d6e]">
                Your intelligent workspace
              </p>

              <h1 className="text-3xl font-bold leading-tight tracking-tight text-[#5e4749] sm:text-4xl lg:text-4xl">
                Your documents.
                <br />
                Your questions.
                <br />
                <span className="text-[#796d6e]">Clear answers.</span>
              </h1>

              <p className="mt-4 max-w-md text-sm leading-6 text-[#625657] sm:text-base">
                Bring your documents together, ask questions in natural
                language, and get AI-powered answers backed by source
                references.
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-4">
            <div className="max-w-sm rounded-2xl border border-[#5e4749]/15 bg-white/50 p-4 backdrop-blur-sm">
              <div className="mb-3 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#5e4749] text-lg text-white">
                  ✦
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#5e4749]">
                    AI-powered document chat
                  </p>
                  <p className="text-xs text-[#796d6e]">
                    Find information faster
                  </p>
                </div>
              </div>
              <p className="text-sm leading-6 text-[#625657]">
                Upload your files and turn information into answers you can
                understand and verify.
              </p>
            </div>

            <p className="mt-4 text-xs font-medium tracking-wide text-[#796d6e]">
              DOCUMIND AI · YOUR DOCUMENT ASSISTANT
            </p>
          </div>

          {/* Decorative shapes */}
          <div className="pointer-events-none absolute -right-20 top-20 h-64 w-64 rounded-full border border-[#5e4749]/10" />
          <div className="pointer-events-none absolute -right-10 top-32 h-44 w-44 rounded-full border border-[#5e4749]/10" />
          <div className="pointer-events-none absolute -bottom-24 right-20 h-64 w-64 rounded-full bg-[#5e4749]/5" />
        </section>

        {/* RIGHT AUTHENTICATION PANEL */}
        <section className="flex items-center justify-center bg-[#f7faf6] px-6 py-6 sm:px-10 lg:px-12">
          <div className="w-full max-w-xs">
            <div className="mb-10">
              <p className="mb-3 text-sm font-semibold uppercase tracking-[0.16em] text-[#796d6e]">
                {isLogin ? "Welcome back" : "Get started"}
              </p>

              <h2 className="text-3xl font-bold tracking-tight text-[#5e4749] sm:text-4xl">
                {isLogin ? "Sign in to DocuMind" : "Create your account"}
              </h2>

              <p className="mt-3 text-sm leading-6 text-[#796d6e]">
                {isLogin
                  ? "Enter your details to access your document workspace."
                  : "Create an account to upload documents and start chatting with AI."}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label
                  htmlFor="email"
                  className="mb-2 block text-sm font-semibold text-[#5e4749]"
                >
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#c5d4c2] bg-white px-4 py-3.5 text-sm text-[#34292a] outline-none transition placeholder:text-[#a49a9a] focus:border-[#5e4749] focus:ring-4 focus:ring-[#5e4749]/10"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-2 block text-sm font-semibold text-[#5e4749]"
                >
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-xl border border-[#c5d4c2] bg-white px-4 py-3.5 text-sm text-[#34292a] outline-none transition placeholder:text-[#a49a9a] focus:border-[#5e4749] focus:ring-4 focus:ring-[#5e4749]/10"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#5e4749] px-5 py-3.5 text-sm font-semibold text-white shadow-md shadow-[#5e4749]/15 transition hover:bg-[#493638] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading
                  ? "Please wait..."
                  : isLogin
                    ? "Sign in"
                    : "Create account"}
              </button>
            </form>

            {message && (
              <p className="mt-5 rounded-xl border border-[#c5d4c2] bg-[#eaf1e7] p-4 text-center text-sm text-[#5e4749]">
                {message}
              </p>
            )}

            <div className="my-8 border-t border-[#dce5d9]" />

            <p className="text-center text-sm text-[#796d6e]">
              {isLogin
                ? "Don't have an account?"
                : "Already have an account?"}{" "}
              <button
                type="button"
                onClick={() => {
                  setIsLogin(!isLogin);
                  setMessage("");
                }}
                className="font-semibold text-[#5e4749] underline-offset-4 hover:underline"
              >
                {isLogin ? "Sign up" : "Sign in"}
              </button>
            </p>

            <p className="mt-12 text-center text-xs text-[#a49a9a]">
              © {new Date().getFullYear()} DocuMind AI
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
