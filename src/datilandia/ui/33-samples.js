/* datilandia · ui · 33-samples */
"use strict";

    /* =====================================================================
       14 · EXAMPLE PROJECTS
       The three projects under samples/ are embedded in the page (gzipped and
       encoded in base64), so the Samples & tests window can open them even
       from file://. Loading one does not run its battery: the Tests button of
       that window starts it when the user asks for it.
       ===================================================================== */

    const UiSamples = {
      /** The three example projects, in the order of the buttons. */
      DOMAINS: ["education", "enterprise", "health"],

      /** The data block that the build writes into the page. */
      data() {
        const node = document.getElementById("samples-data");
        if (!node) {
          return null;
        }
        try {
          return JSON.parse(node.textContent);
        } catch (err) {
          return null;
        }
      },

      /** Example of one domain, in the interface language when it exists. */
      sampleOf(domain) {
        const data = UiSamples.data();
        if (!data) {
          return null;
        }
        const language = I18n.current === "en" ? "en" : "es";
        return (data[language] && data[language][domain])
          || (data.es && data.es[domain])
          || null;
      },

      /** Decompresses the gzip stored in base64 and returns the JSON text. */
      async textOf(sample) {
        if (typeof DecompressionStream !== "function") {
          throw new Error(I18n.t("samples.noDecompression"));
        }
        const binary = atob(sample.data);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) {
          bytes[index] = binary.charCodeAt(index);
        }
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
        return new Response(stream).text();
      },

      /** Loads one example: asks before discarding changes, decompresses the
       *  project and opens it with the normal project loader. */
      async load(domain) {
        const sample = UiSamples.sampleOf(domain);
        if (!sample) {
          await Dialogs.alert(I18n.t("samples.unavailable"));
          return false;
        }
        if (!(await UiProject.confirmDiscard(I18n.t("samples.loadAction")))) {
          setStatus(I18n.t("samples.loadCancelled"));
          return false;
        }
        try {
          return await Busy.run(I18n.t("busy.loadingSample"), async () => {
            const text = await UiSamples.textOf(sample);
            // A sample loads as a normal project but its battery is not run
            // yet: the user starts it from the Samples & tests window.
            const loaded = UiProject.openText(text, sample.file, { runTests: false });
            if (loaded) {
              // The sample is not a file the browser can overwrite: «Save
              // project» must ask for a destination again.
              UiProject.fileHandle = null;
              setStatus(I18n.t("samples.loaded", { name: Store.project.name }));
            }
            return loaded;
          });
        } catch (err) {
          await Dialogs.alert(I18n.t("samples.loadError", { name: sample.file, message: err.message }));
          return false;
        }
      },

      /** Wires the three example buttons of the Tests window. */
      bind() {
        UiSamples.DOMAINS.forEach((domain) => {
          document.getElementById("btn-sample-" + domain).addEventListener("click", () => UiSamples.load(domain));
        });
      },
    };
