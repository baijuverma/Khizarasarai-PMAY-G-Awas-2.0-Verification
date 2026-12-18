import { For, Show, createMemo, createSignal, type JSX } from "solid-js";
import {
  portalState,
  saveStateToLocal,
  scheduleFirebaseMetaPush,
  setPortalState,
} from "@shared/db";
import {
  DEFAULT_MASTER_PIN,
  DEFAULT_PUBLIC_PIN,
  DEFAULT_SAHAYAK_PIN,
  DEFAULT_SUPER_MASTER_PIN,
  DEFAULT_VILLAGE_JC_PREFIXES,
  getPanchayatCanonical,
  getPanchayatInfo,
  getPanchayatVbgramgUrl,
  getVillagePrefix,
  isSuperMasterUser,
  normVillageKey,
  showToast,
} from "@shared/lib";

function compressSignatureFile(file: File, onDone: (dataUrl: string) => void): void {
  const reader = new FileReader();
  reader.onload = () => {
    const rawDataUrl = String(reader.result || "");
    const imgObj = new Image();
    imgObj.onload = () => {
      try {
        const maxW = 360;
        const maxH = 140;
        const scale = Math.min(1, maxW / imgObj.width, maxH / imgObj.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(imgObj.width * scale));
        canvas.height = Math.max(1, Math.round(imgObj.height * scale));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(imgObj, 0, 0, canvas.width, canvas.height);
          onDone(canvas.toDataURL("image/png"));
          return;
        }
      } catch {
        // fallback to raw
      }
      onDone(rawDataUrl);
    };
    imgObj.src = rawDataUrl;
  };
  reader.readAsDataURL(file);
}

export function MasterSetupModal(): JSX.Element {
  const [subtab, setSubtab] = createSignal<"sahayak" | "panchayat">("sahayak");
  const isSuper = () => isSuperMasterUser(portalState.auth);

  const villageRows = createMemo(() => {
    const villageSet = new Map<string, { gp: string; vil: string }>();
    const registerVillage = (gp: string, vil: string) => {
      const g = getPanchayatCanonical(gp, undefined, portalState.masterPanchayats);
      const v = String(vil || "").trim();
      if (!g || g === "OTHER" || !v) return;
      const vk = normVillageKey(g, v);
      if (!villageSet.has(vk)) villageSet.set(vk, { gp: g, vil: v });
    };

    for (const k of Object.keys(DEFAULT_VILLAGE_JC_PREFIXES)) {
      const [g, v] = k.split("|");
      registerVillage(g, v);
    }
    for (const k of Object.keys(portalState.villageJobCardPrefixes || {})) {
      const [g, v] = k.split("|");
      registerVillage(g, v);
    }
    for (const k of Object.keys(portalState.learnedVillagePrefixes || {})) {
      const [g, v] = k.split("|");
      registerVillage(g, v);
    }
    for (const r of portalState.records) {
      if (r.village) registerVillage(r.panchayat, r.village);
    }
    return Array.from(villageSet.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  });

  const persistMeta = () => {
    saveStateToLocal();
    scheduleFirebaseMetaPush();
  };

  const toggleSahayakGp = (sahayakId: string, gpRaw: string) => {
    if (!isSuper()) return;
    const gp = getPanchayatCanonical(gpRaw, undefined, portalState.masterPanchayats);
    const targetSah = portalState.sahayaks.find((s) => s.id === sahayakId);
    if (!targetSah || !gp) return;

    const alreadyAssigned = targetSah.panchayats.some(
      (p) => getPanchayatCanonical(p, undefined, portalState.masterPanchayats) === gp,
    );
    const nextSahayaks = portalState.sahayaks.map((s) => {
      const filtered = s.panchayats.filter(
        (p) => getPanchayatCanonical(p, undefined, portalState.masterPanchayats) !== gp,
      );
      if (s.id === sahayakId && !alreadyAssigned) {
        return { ...s, panchayats: [...filtered, gp] };
      }
      return { ...s, panchayats: filtered };
    });
    setPortalState("sahayaks", nextSahayaks);
    persistMeta();
  };

  const handleUploadSig = (
    target: "supervisor" | "bdo" | "sahayak",
    file: File | undefined,
    sid?: string,
  ) => {
    if (!file || !isSuper()) return;
    compressSignatureFile(file, (dataUrl) => {
      if (target === "supervisor") {
        setPortalState("supervisorSignature", dataUrl);
      } else if (target === "bdo") {
        setPortalState("bdoSignature", dataUrl);
      } else if (sid) {
        setPortalState("sahayaks", (s) => s.id === sid, "signature", dataUrl);
      }
      persistMeta();
      showToast("✍️ डिजिटल हस्ताक्षर सुरक्षित सेव हो गया!");
    });
  };

  return (
    <Show when={portalState.setupModalOpen && isSuper()}>
      <div class="no-print fixed inset-0 z-50 flex items-center justify-center bg-stone-900/75 p-4 backdrop-blur-sm">
        <div class="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl">
          <div class="flex items-center justify-between border-b border-stone-200 bg-stone-50 px-6 py-4">
            <div>
              <h3 class="text-base font-extrabold text-stone-900">
                ⚙️ मास्टर एडमिन सेटअप — सहायक, पंचायत व PIN
              </h3>
              <p class="text-xs text-stone-500">
                यहाँ किए गए बदलाव तुरंत Firebase Live के ज़रिए सभी डिवाइस पर लागू होंगे
              </p>
            </div>
            <button
              type="button"
              aria-label="बंद करें"
              onClick={() => setPortalState("setupModalOpen", false)}
              class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-stone-200 text-sm font-bold text-stone-700 hover:bg-stone-300"
            >
              ✕
            </button>
          </div>

          <div class="flex flex-wrap gap-2 border-b border-stone-200 bg-white px-6 py-3 text-xs font-extrabold">
            <button
              type="button"
              onClick={() => setSubtab("sahayak")}
              class={`cursor-pointer rounded-xl px-3.5 py-2 transition ${
                subtab() === "sahayak"
                  ? "bg-emerald-800 text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              👷 सहायक प्रभार व PIN
            </button>
            <button
              type="button"
              onClick={() => setSubtab("panchayat")}
              class={`cursor-pointer rounded-xl px-3.5 py-2 transition ${
                subtab() === "panchayat"
                  ? "bg-emerald-800 text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              🏘️ पंचायत लिंक एवं ग्राम जॉब कार्ड कोड
            </button>
          </div>

          <div class="flex-1 overflow-y-auto p-6">
            <Show
              when={subtab() === "sahayak"}
              fallback={
                <div class="space-y-6">
                  <div>
                    <h4 class="mb-2 text-xs font-extrabold text-stone-900">
                      🔗 पंचायतवार 3-अंकीय कोड व VB-G RAM G डायरेक्ट रजिस्टर लिंक
                    </h4>
                    <div class="space-y-2">
                      <For each={portalState.masterPanchayats}>
                        {(p) => {
                          const info = () => getPanchayatInfo(p.code, portalState.masterPanchayats);
                          const resolvedUrl = () =>
                            getPanchayatVbgramgUrl(p.code, "", portalState.masterPanchayats);
                          return (
                            <div class="grid grid-cols-1 gap-2 rounded-2xl border border-stone-200 bg-stone-50 p-3 sm:grid-cols-12">
                              <div class="flex items-center text-xs font-extrabold text-emerald-900 sm:col-span-3">
                                {p.code} {info().hi ? `(${info().hi})` : ""}
                              </div>
                              <div class="sm:col-span-2">
                                <input
                                  type="text"
                                  value={info().jcCode || ""}
                                  onChange={(e) => {
                                    setPortalState(
                                      "masterPanchayats",
                                      (gp) => gp.code === p.code,
                                      "jcCode",
                                      e.currentTarget.value.trim(),
                                    );
                                    persistMeta();
                                  }}
                                  placeholder="014"
                                  class="min-h-8 w-full rounded-lg border border-stone-300 bg-white px-2 font-mono text-xs font-bold text-stone-900"
                                />
                              </div>
                              <div class="sm:col-span-7">
                                <input
                                  type="url"
                                  value={resolvedUrl()}
                                  onChange={(e) => {
                                    setPortalState(
                                      "masterPanchayats",
                                      (gp) => gp.code === p.code,
                                      "url",
                                      e.currentTarget.value.trim(),
                                    );
                                    persistMeta();
                                  }}
                                  class="min-h-8 w-full rounded-lg border border-stone-300 bg-white px-2.5 text-xs text-stone-800"
                                />
                              </div>
                            </div>
                          );
                        }}
                      </For>
                    </div>
                  </div>

                  <div>
                    <h4 class="mb-1 text-xs font-extrabold text-stone-900">
                      🏘️ ग्रामवार 8-अंकीय जॉब कार्ड प्रीफ़िक्स (ऑटो-फ़िल एवं क्रॉस-वेरिफ़िकेशन)
                    </h4>
                    <div class="max-h-72 space-y-2 overflow-y-auto pr-1">
                      <For each={villageRows()}>
                        {([vk, item]) => {
                          const pref = () =>
                            getVillagePrefix(
                              item.gp,
                              item.vil,
                              portalState.villageJobCardPrefixes,
                              portalState.learnedVillagePrefixes,
                              portalState.masterPanchayats,
                            ).prefix;
                          return (
                            <div class="grid grid-cols-1 gap-2 rounded-xl border border-stone-200 bg-white p-2.5 sm:grid-cols-12">
                              <div class="flex items-center text-xs font-bold text-stone-800 sm:col-span-5">
                                <span class="text-emerald-900">{item.gp}</span>
                                <span class="mx-1.5 text-stone-400">→</span>
                                <span>{item.vil}</span>
                              </div>
                              <div class="sm:col-span-7">
                                <input
                                  type="text"
                                  value={pref()}
                                  onChange={(e) => {
                                    setPortalState(
                                      "villageJobCardPrefixes",
                                      vk,
                                      e.currentTarget.value.trim().toUpperCase(),
                                    );
                                    persistMeta();
                                  }}
                                  class="min-h-8 w-full rounded-lg border border-stone-300 bg-stone-50 px-2.5 font-mono text-xs font-bold text-stone-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
                                />
                              </div>
                            </div>
                          );
                        }}
                      </For>
                    </div>
                  </div>
                </div>
              }
            >
              <div class="space-y-6">
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div class="rounded-2xl border border-amber-300 bg-amber-50/80 p-4">
                    <div class="text-xs font-extrabold text-amber-950">
                      👑 सुपर मास्टर अथॉरिटी PIN
                    </div>
                    <p class="mt-0.5 text-[11px] text-amber-800">
                      पूर्ण नियंत्रण (PIN/सेटअप/डेटा) केवल आपके पास
                    </p>
                    <input
                      type="text"
                      value={portalState.superMasterPin || DEFAULT_SUPER_MASTER_PIN}
                      onChange={(e) => {
                        setPortalState("superMasterPin", e.currentTarget.value.trim());
                        persistMeta();
                      }}
                      class="mt-2 min-h-9 w-full rounded-xl border border-amber-400 bg-white px-3 font-mono text-sm font-extrabold tracking-widest text-stone-900 focus:border-amber-700 focus:outline-none"
                    />
                  </div>

                  <div class="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                    <div class="text-xs font-extrabold text-emerald-950">🛡️ फ्रंट मास्टर PIN</div>
                    <p class="mt-0.5 text-[11px] text-emerald-800">
                      सामान्य मास्टर व्यू व रिपोर्ट देखने के लिए
                    </p>
                    <input
                      type="text"
                      value={portalState.masterPin || DEFAULT_MASTER_PIN}
                      onChange={(e) => {
                        setPortalState("masterPin", e.currentTarget.value.trim());
                        persistMeta();
                      }}
                      class="mt-2 min-h-9 w-full rounded-xl border border-emerald-300 bg-white px-3 font-mono text-sm font-extrabold tracking-widest text-stone-900 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>

                  <div class="rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
                    <div class="text-xs font-extrabold text-sky-950">👁️ पब्लिक व्यू PIN</div>
                    <p class="mt-0.5 text-[11px] text-sky-800">पब्लिक लॉगिन पासवर्ड यहाँ से बदलें</p>
                    <input
                      type="text"
                      value={portalState.publicPin || DEFAULT_PUBLIC_PIN}
                      onChange={(e) => {
                        setPortalState("publicPin", e.currentTarget.value.trim());
                        persistMeta();
                      }}
                      class="mt-2 min-h-9 w-full rounded-xl border border-sky-300 bg-white px-3 font-mono text-sm font-extrabold tracking-widest text-stone-900 focus:border-sky-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div
                  class={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
                    portalState.showSahayakActionTabs
                      ? "border-emerald-300 bg-emerald-50/80"
                      : "border-stone-300 bg-stone-100"
                  }`}
                >
                  <div>
                    <div class="text-xs font-extrabold text-stone-900">
                      👁️ सहायक लॉगिन पर प्रपत्र PDF / Excel / डाउनलोड टैब स्थिति:{" "}
                      <span
                        class={
                          portalState.showSahayakActionTabs ? "text-emerald-800" : "text-rose-700"
                        }
                      >
                        {portalState.showSahayakActionTabs
                          ? "अभी दिख रहे हैं (Visible)"
                          : "अभी छिपे हुए हैं (Hidden)"}
                      </span>
                    </div>
                    <p class="mt-0.5 text-[11px] text-stone-600">
                      सभी सहायकों के लॉगिन पर स्वीकृति प्रपत्र PDF, Excel व CSV टैब चालू या बंद करें
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalState("showSahayakActionTabs", !portalState.showSahayakActionTabs);
                      persistMeta();
                    }}
                    class={`min-h-10 cursor-pointer rounded-xl px-4 text-xs font-extrabold text-white shadow-sm transition ${
                      portalState.showSahayakActionTabs
                        ? "bg-rose-700 hover:bg-rose-800"
                        : "bg-emerald-800 hover:bg-emerald-900"
                    }`}
                  >
                    {portalState.showSahayakActionTabs
                      ? "🙈 सहायक से टैब Hide करें"
                      : "👁️ सहायक के लिए टैब Unhide करें"}
                  </button>
                </div>

                <div
                  class={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
                    portalState.enableDigitalSignatures
                      ? "border-indigo-300 bg-indigo-50/80"
                      : "border-stone-300 bg-stone-100"
                  }`}
                >
                  <div>
                    <div class="text-xs font-extrabold text-stone-900">
                      ✍️ मास्टर डिजिटल हस्ताक्षर नियंत्रण:{" "}
                      <span
                        class={
                          portalState.enableDigitalSignatures ? "text-indigo-800" : "text-rose-700"
                        }
                      >
                        {portalState.enableDigitalSignatures ? "ON (सक्रिय)" : "OFF (सभी बंद)"}
                      </span>
                    </div>
                    <p class="mt-0.5 text-[11px] text-stone-600">
                      नीचे पर्यवेक्षक, BDO और प्रत्येक सहायक के सामने अलग Sign ON/OFF बटन है
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalState(
                        "enableDigitalSignatures",
                        !portalState.enableDigitalSignatures,
                      );
                      persistMeta();
                    }}
                    class={`min-h-10 cursor-pointer rounded-xl px-4 text-xs font-extrabold text-white shadow-sm transition ${
                      portalState.enableDigitalSignatures
                        ? "bg-rose-700 hover:bg-rose-800"
                        : "bg-indigo-800 hover:bg-indigo-900"
                    }`}
                  >
                    {portalState.enableDigitalSignatures
                      ? "🔴 सभी Sign एक साथ OFF करें"
                      : "🟢 डिजिटल हस्ताक्षर ON करें"}
                  </button>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div class="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
                    <div class="flex items-center justify-between gap-2">
                      <div class="text-xs font-extrabold text-indigo-950">
                        ✍️ ग्रामीण आवास पर्यवेक्षक, खिजरसराय
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPortalState(
                            "enableSupervisorSignature",
                            portalState.enableSupervisorSignature === false,
                          );
                          persistMeta();
                        }}
                        class={`cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-extrabold text-white ${
                          portalState.enableSupervisorSignature !== false
                            ? "bg-emerald-700"
                            : "bg-rose-700"
                        }`}
                      >
                        {portalState.enableSupervisorSignature !== false
                          ? "🟢 Sign ON"
                          : "🔴 Sign OFF"}
                      </button>
                    </div>
                    <div class="mt-2.5 flex items-center gap-2">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) =>
                          handleUploadSig("supervisor", e.currentTarget.files?.[0])
                        }
                        class="w-full text-[11px] file:mr-2 file:cursor-pointer file:rounded-lg file:border-0 file:bg-indigo-800 file:px-3 file:py-1.5 file:text-[11px] file:font-extrabold file:text-white"
                      />
                      <Show when={portalState.supervisorSignature}>
                        <img
                          src={portalState.supervisorSignature}
                          alt="Supervisor Sign"
                          class={`h-10 max-w-[90px] rounded border border-stone-300 bg-white object-contain px-1 ${
                            portalState.enableSupervisorSignature === false
                              ? "opacity-35 grayscale"
                              : ""
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setPortalState("supervisorSignature", "");
                            persistMeta();
                          }}
                          class="cursor-pointer rounded bg-rose-100 px-2 py-1 text-[10px] font-bold text-rose-700"
                        >
                          ✕
                        </button>
                      </Show>
                    </div>
                  </div>

                  <div class="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                    <div class="flex items-center justify-between gap-2">
                      <div class="text-xs font-extrabold text-emerald-950">
                        ✍️ प्रखंड विकास पदाधिकारी (BDO), खिजरसराय
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPortalState(
                            "enableBdoSignature",
                            portalState.enableBdoSignature === false,
                          );
                          persistMeta();
                        }}
                        class={`cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-extrabold text-white ${
                          portalState.enableBdoSignature !== false
                            ? "bg-emerald-700"
                            : "bg-rose-700"
                        }`}
                      >
                        {portalState.enableBdoSignature !== false ? "🟢 Sign ON" : "🔴 Sign OFF"}
                      </button>
                    </div>
                    <div class="mt-2.5 flex items-center gap-2">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUploadSig("bdo", e.currentTarget.files?.[0])}
                        class="w-full text-[11px] file:mr-2 file:cursor-pointer file:rounded-lg file:border-0 file:bg-emerald-800 file:px-3 file:py-1.5 file:text-[11px] file:font-extrabold file:text-white"
                      />
                      <Show when={portalState.bdoSignature}>
                        <img
                          src={portalState.bdoSignature}
                          alt="BDO Sign"
                          class={`h-10 max-w-[90px] rounded border border-stone-300 bg-white object-contain px-1 ${
                            portalState.enableBdoSignature === false ? "opacity-35 grayscale" : ""
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setPortalState("bdoSignature", "");
                            persistMeta();
                          }}
                          class="cursor-pointer rounded bg-rose-100 px-2 py-1 text-[10px] font-bold text-rose-700"
                        >
                          ✕
                        </button>
                      </Show>
                    </div>
                  </div>
                </div>

                <div class="space-y-3">
                  <h4 class="text-xs font-extrabold text-stone-900">
                    👷 आवास सहायक सूची, PIN व व्यक्तिगत हस्ताक्षर ON/OFF
                  </h4>
                  <For each={portalState.sahayaks}>
                    {(s) => {
                      const assignedSet = createMemo(
                        () =>
                          new Set(
                            (s.panchayats || []).map((p) =>
                              getPanchayatCanonical(p, undefined, portalState.masterPanchayats),
                            ),
                          ),
                      );
                      return (
                        <div class="space-y-3 rounded-2xl border border-stone-200 bg-stone-50 p-4">
                          <div class="grid grid-cols-1 items-center gap-2 sm:grid-cols-12">
                            <div class="sm:col-span-4">
                              <label class="mb-1 block text-[10px] font-bold text-stone-500">
                                सहायक का नाम
                              </label>
                              <input
                                type="text"
                                value={s.name}
                                onChange={(e) => {
                                  setPortalState(
                                    "sahayaks",
                                    (it) => it.id === s.id,
                                    "name",
                                    e.currentTarget.value.trim(),
                                  );
                                  persistMeta();
                                }}
                                class="min-h-9 w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-900"
                              />
                            </div>
                            <div class="sm:col-span-3">
                              <label class="mb-1 block text-[10px] font-bold text-stone-500">
                                लॉगिन PIN
                              </label>
                              <input
                                type="text"
                                value={s.pin || DEFAULT_SAHAYAK_PIN}
                                onChange={(e) => {
                                  setPortalState(
                                    "sahayaks",
                                    (it) => it.id === s.id,
                                    "pin",
                                    e.currentTarget.value.trim(),
                                  );
                                  persistMeta();
                                }}
                                class="min-h-9 w-full rounded-xl border border-stone-300 bg-white px-3 font-mono text-xs font-extrabold text-stone-900"
                              />
                            </div>
                            <div class="sm:col-span-5">
                              <div class="mb-1 flex items-center justify-between gap-1">
                                <label class="block text-[10px] font-bold text-emerald-800">
                                  ✍️ डिजिटल हस्ताक्षर (Sign)
                                </label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPortalState(
                                      "sahayaks",
                                      (it) => it.id === s.id,
                                      "enableSignature",
                                      s.enableSignature === false,
                                    );
                                    persistMeta();
                                  }}
                                  class={`cursor-pointer rounded px-2 py-0.5 text-[10px] font-extrabold text-white ${
                                    s.enableSignature !== false ? "bg-emerald-700" : "bg-rose-700"
                                  }`}
                                >
                                  {s.enableSignature !== false ? "🟢 Sign ON" : "🔴 Sign OFF"}
                                </button>
                              </div>
                              <div class="flex items-center gap-2">
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) =>
                                    handleUploadSig("sahayak", e.currentTarget.files?.[0], s.id)
                                  }
                                  class="w-full text-[11px] file:mr-2 file:cursor-pointer file:rounded-lg file:border-0 file:bg-emerald-800 file:px-2.5 file:py-1 file:text-[10px] file:font-extrabold file:text-white"
                                />
                                <Show when={s.signature}>
                                  <img
                                    src={s.signature}
                                    alt="Sign"
                                    class={`h-8 max-w-[70px] rounded border border-stone-300 bg-white object-contain px-1 ${
                                      s.enableSignature === false ? "opacity-35 grayscale" : ""
                                    }`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPortalState(
                                        "sahayaks",
                                        (it) => it.id === s.id,
                                        "signature",
                                        "",
                                      );
                                      persistMeta();
                                    }}
                                    class="cursor-pointer rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700"
                                  >
                                    ✕
                                  </button>
                                </Show>
                              </div>
                            </div>
                          </div>

                          <div>
                            <div class="mb-1.5 text-[11px] font-bold text-stone-600">
                              प्रभार की पंचायतें चुनें:
                            </div>
                            <div class="flex flex-wrap gap-1.5">
                              <For each={portalState.masterPanchayats}>
                                {(p) => {
                                  const gpCode = getPanchayatCanonical(
                                    p.code,
                                    undefined,
                                    portalState.masterPanchayats,
                                  );
                                  const active = () => assignedSet().has(gpCode);
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => toggleSahayakGp(s.id, gpCode)}
                                      class={`cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-extrabold transition ${
                                        active()
                                          ? "bg-emerald-800 text-white shadow-sm"
                                          : "border border-stone-300 bg-white text-stone-600 hover:bg-stone-100"
                                      }`}
                                    >
                                      {active() ? "✓ " : ""}
                                      {gpCode}
                                    </button>
                                  );
                                }}
                              </For>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  </For>
                </div>

                <div class="flex justify-end border-t border-stone-200 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      persistMeta();
                      setPortalState("setupModalOpen", false);
                      showToast("✅ सभी मास्टर, पब्लिक और सहायक PIN लाइव सेव हो गए!");
                    }}
                    class="min-h-10 cursor-pointer rounded-xl bg-emerald-800 px-5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-900"
                  >
                    💾 सभी PIN व सेटअप सेव करें
                  </button>
                </div>
              </div>
            </Show>
          </div>
        </div>
      </div>
    </Show>
  );
}
