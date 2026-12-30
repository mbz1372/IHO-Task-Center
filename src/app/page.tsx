"use client";
import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import SupplyOS from "./supply-os/page";
export default function Home() {
  useEffect(() => {
    // Some OAuth configurations return to the site root.
    const started = Number(sessionStorage.getItem("todo-login"));
    if (!supabase || Date.now() - started >= 600000) return;
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      if (session) location.replace("/todo");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return <SupplyOS />;
}
