import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import { extractNativeArticle } from "@/utils/extractNativeArticle";

const FIXTURES_DIR = join(import.meta.dir, "__fixtures__", "articles");

function readFixture(name: string): string {
  return readFileSync(join(FIXTURES_DIR, name), "utf-8");
}

describe("extractNativeArticle", () => {
  test("extracts the AD (DPG) fixture into a structured article", async () => {
    const html = readFixture("ad-nl-huwelijk.content.html");

    const result = await extractNativeArticle(html, {
      host: "www.ad.nl",
      baseURL: "https://archive.is/8TX6U",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toContain("Bijzonder huwelijk");
    expect(result.article.title).toContain("Berlinda");
    expect(result.article.title).not.toMatch(/…$/);
    expect(result.article.byline).toBe("Elisabetta Santangelo");
    expect(result.article.content).toContain('data-payless-author-name="true"');
    expect(result.article.content).toMatch(
      /data-payless-author-name="true"[^>]*>[\s\S]*?Elisabetta Santangelo[\s\S]*?Schrijft over/
    );
    expect(result.article.length).toBeGreaterThan(200);
    expect(result.article.textContent).toContain("Natasja");
    expect(result.article.images.length).toBeGreaterThan(0);
    for (const image of result.article.images) {
      expect(image.src.startsWith("https://archive.is/8TX6U/")).toBe(true);
    }
    // Related-article chrome after the article-content-bottom marker must
    // not leak into the extracted body.
    expect(result.article.content).not.toContain("Veiligheidsraad leidt onderzoek");
    expect(result.article.content).not.toMatch(/<figcaption[^>]*>[\s\S]*?<svg/i);
    expect(result.article.content).not.toContain("Lees meer");
    expect(result.article.content).not.toMatch(/Volg .+ op sociale media/i);
    expect(result.article.content).not.toContain("Google-favoriet");
    expect(result.article.content).not.toContain("google.com/preferences/source");
    expect(result.article.content).not.toContain("<span></span>");
    expect(result.article.content).not.toContain("<section></section>");
  });

  test("prefers full h1 over truncated og:title and strips caption icons", async () => {
    const paragraphs = Array.from(
      { length: 6 },
      (_, i) =>
        `<p>Paragraaf ${i} met genoeg tekst om Readability te overtuigen dat dit een echt nieuwsartikel is.</p>`
    ).join("");

    const html = `<!DOCTYPE html><html><head>
      <title>Short</title>
      <meta property="og:title" content="Bijzonder huwelijk: Natasja (51) trouwt niet alleen met Erik (51), ma…" />
      <meta name="twitter:title" content="Bijzonder huwelijk: Natasja (51) trouwt niet alleen met Erik (51), ma…" />
    </head><body>
      <div id="CONTENT">
        <article id="article-content">
          <h1>Bijzonder huwelijk: Natasja (51) trouwt niet alleen met Erik (51), maar óók met Berlinda (55)</h1>
          <a href="https://www.ad.nl/auteur/elisabetta-santangelo/">Elisabetta Santangelo</a>
          <figure>
            <img src="/photo.jpg" alt="" />
            <figcaption><span><svg width="8" height="8"><polygon points="0 0" /></svg></span><span><strong>Caption text</strong></span></figcaption>
          </figure>
          ${paragraphs}
        </article>
      </div>
    </body></html>`;

    const result = await extractNativeArticle(html, {
      host: "www.ad.nl",
      baseURL: "https://archive.is/8TX6U",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toContain("Berlinda");
    expect(result.article.title).not.toMatch(/…$/);
    expect(result.article.byline).toBe("Elisabetta Santangelo");
    expect(result.article.content).toContain("Caption text");
    expect(result.article.content).not.toMatch(/<figcaption[^>]*>[\s\S]*?<svg/i);
  });

  test("extracts the FT Musk fixture into a structured article", async () => {
    const html = readFixture("ft-musk.content.html");

    const result = await extractNativeArticle(html, {
      host: "www.ft.com",
      baseURL: "https://archive.is/iqyNt",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toContain("Elon Musk");
    expect(result.article.title).not.toMatch(/Financial Times/i);
    expect(result.article.byline).toBe("Roula Khalaf");
    expect(result.article.length).toBeGreaterThan(200);
    expect(result.article.textContent).toContain("Tesla");
    expect(result.article.content).not.toContain("opens a new window");
    expect(result.article.content).not.toMatch(/Promoted Content/i);
    // Hero sits beside #o-topper (empty alt) — must be re-injected as lead.
    expect(result.article.content).toContain(
      "e0e5ab99e7256766153b44517f4b2e157f4cef14"
    );
    expect(result.article.content).toContain("Seb Jarnot");
    expect(result.article.content).not.toContain("/iqyNt/iqyNt/");
    // Lunch-with-the-FT bill card kept and marked as an aside.
    expect(result.article.content).toContain("Fonda San Miguel");
    expect(result.article.content).toContain("$198.37");
    expect(result.article.content).toMatch(
      /data-payless-aside="menu"[\s\S]*Fonda San Miguel[\s\S]*\$198\.37/
    );
    for (const image of result.article.images) {
      expect(image.src.startsWith("https://archive.is/iqyNt/")).toBe(true);
    }
  });

  test("extracts the FT HTSI fixture into a structured article", async () => {
    const html = readFixture("ft-htsi.content.html");

    const result = await extractNativeArticle(html, {
      host: "www.ft.com",
      baseURL: "https://archive.is/CXjOT",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toContain("pull of Country");
    expect(result.article.title).not.toMatch(/Financial Times/i);
    expect(result.article.byline).toBe("Jo Ellison");
    expect(result.article.byline).not.toMatch(/Accessibility/i);
    expect(result.article.length).toBeGreaterThan(200);
    expect(result.article.textContent).toContain("mudlarking");
    expect(result.article.content).not.toMatch(/newsletter/i);
    expect(result.article.textContent).not.toMatch(/newsletter/i);
    expect(result.article.content).not.toContain(
      "straight into your inbox"
    );
  });

  test("strips FT How To Spend It newsletter CTA paragraphs", async () => {
    const paragraphs = Array.from(
      { length: 6 },
      (_, i) =>
        `<p>Paragraaf ${i} met genoeg tekst om Readability te overtuigen dat dit een echt nieuwsartikel is.</p>`
    ).join("");

    const html = `<!DOCTYPE html><html><body><div id="CONTENT">
      <div id="o-topper"><h1>HTSI editor’s letter: the pull of Country</h1></div>
      <div id="site-content">
        <a href="https://www.ft.com/jo-ellison">Jo Ellison</a>
        ${paragraphs}
        <p>For the best of How To Spend It straight into your inbox, sign&nbsp;up to our&nbsp;newsletter at <a href="https://www.ft.com/newsletters">ft.com/newsletters</a></p>
      </div>
    </div></body></html>`;

    const result = await extractNativeArticle(html, {
      host: "www.ft.com",
      baseURL: "https://archive.is/CXjOT",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.article.content).not.toContain("straight into your inbox");
    expect(result.article.content).not.toContain("newsletters");
  });

  test("never uses FT Accessibility help chrome as the byline", async () => {
    const paragraphs = Array.from(
      { length: 6 },
      (_, i) =>
        `<p>Paragraaf ${i} met genoeg tekst om Readability te overtuigen dat dit een echt nieuwsartikel is.</p>`
    ).join("");

    const html = `<!DOCTYPE html><html><body><div id="CONTENT">
      <div id="o-topper"><h1>HTSI editor’s letter: the pull of Country</h1></div>
      <div id="site-content">
        <a href="https://www.ft.com/accessibility">Accessibility help</a>
        <a href="https://www.ft.com/jo-ellison">Jo Ellison</a>
        <time datetime="2022-01-29">January 29 2022</time>
        ${paragraphs}
      </div>
    </div></body></html>`;

    const result = await extractNativeArticle(html, {
      host: "www.ft.com",
      baseURL: "https://archive.is/CXjOT",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.article.byline).toBe("Jo Ellison");
  });

  test("extracts the Volkskrant (DPG template) fixture into a structured article", async () => {
    const html = readFixture("volkskrant-venezuela.content.html");

    const result = await extractNativeArticle(html, {
      host: "www.volkskrant.nl",
      baseURL: "https://archive.is/zUgXu",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toContain("Venezolanen");
    expect(result.article.title).toContain("Amerikanen");
    expect(result.article.title).not.toMatch(/…$/);
    expect(result.article.byline).toBe("Marjolein van de Water");
    expect(result.article.length).toBeGreaterThan(200);
    expect(result.article.textContent).toContain("Maduro");
    expect(result.article.images.length).toBeGreaterThan(0);
    for (const image of result.article.images) {
      expect(image.src.startsWith("https://archive.is/zUgXu/")).toBe(true);
    }
    expect(result.article.content).not.toContain(
      "Dit artikel is geschreven door"
    );
    expect(result.article.content).not.toContain("Lees meer");
    expect(result.article.content).not.toContain("Google-favoriet");
    expect(result.article.content).not.toContain("nieuwsbrief");
    expect(result.article.content).not.toContain("sim_");
    expect(result.article.content).not.toContain("De Volkskrant Ochtend");
    // Mid-sentence Axios link must stay inline (not a lone <a> between <p>s).
    expect(result.article.content).not.toMatch(
      /<\/p>\s*<a[^>]*>[\s\S]*?onthulde[\s\S]*?<\/a>\s*<p/i
    );
    expect(result.article.content).toMatch(
      /Axios[\s\S]*?<a[^>]*>[\s\S]*?onthulde[\s\S]*?<\/a>[\s\S]*?vorige week/i
    );
  });

  test("merges mid-sentence links that Readability split across paragraphs", async () => {
    const paragraphs = Array.from(
      { length: 5 },
      (_, i) =>
        `<p>Paragraaf ${i} met genoeg tekst om Readability te overtuigen dat dit een echt nieuwsartikel is.</p>`
    ).join("");

    const html = `<!DOCTYPE html><html><body><div id="CONTENT">
      <article id="article-content">
        <h1>Testartikel over een gesplitste link in de zin</h1>
        ${paragraphs}
        <div>
          <p>De Amerikaanse nieuwssite <i>Axios</i></p>
          <a href="https://example.com/story"><u> onthulde</u></a>
          <p> vorige week dat Machado onderweg was.</p>
        </div>
        ${paragraphs}
      </article>
    </div></body></html>`;

    const result = await extractNativeArticle(html, {
      host: "www.volkskrant.nl",
      baseURL: "https://archive.is/test",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.content).not.toMatch(
      /<\/p>\s*<a[^>]*>[\s\S]*?onthulde[\s\S]*?<\/a>\s*<p/i
    );
    expect(result.article.content).toMatch(
      /Axios[\s\S]*?onthulde[\s\S]*?vorige week/i
    );
  });

  test("extracts the Trouw (DPG template) fixture into a structured article", async () => {
    const html = readFixture("trouw-vierdaagse.content.html");

    const result = await extractNativeArticle(html, {
      host: "www.trouw.nl",
      baseURL: "https://archive.is/0bjdC",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toContain("militaire dorp");
    expect(result.article.title).toContain("Vierdaagse");
    expect(result.article.title).not.toMatch(/…$/);
    expect(result.article.byline).toBe("Cindy Cloin");
    expect(result.article.length).toBeGreaterThan(200);
    expect(result.article.textContent).toContain("Kamp Heumensoord");
    expect(result.article.images.length).toBeGreaterThan(0);
    for (const image of result.article.images) {
      expect(image.src.startsWith("https://archive.is/0bjdC/")).toBe(true);
    }
    expect(result.article.content).not.toContain("Lees meer");
    expect(result.article.content).not.toMatch(/Volg .+ op sociale media/i);
    expect(result.article.content).not.toContain("Google-favoriet");
    // Visually-hidden SR label + orphaned role line must not break the body.
    expect(result.article.content).not.toContain(
      "Dit artikel is geschreven door"
    );
    expect(result.article.content).not.toContain("correspondent Oost-Nederland");
    expect(result.article.textContent).toMatch(/blarenpost[\s\S]*Na tien minuten/);
  });

  test("extracts the Parool (DPG template) fixture into a structured article", async () => {
    const html = readFixture("parool-taxi.content.html");

    const result = await extractNativeArticle(html, {
      host: "www.parool.nl",
      baseURL: "https://archive.is/R7Hqh",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toContain("taxichauffeurs");
    expect(result.article.title).toContain("Uber");
    expect(result.article.title).not.toMatch(/…$/);
    expect(result.article.title).not.toMatch(/\|\s*Het Parool/i);
    expect(result.article.byline).toBe("Marc Kruyswijk");
    expect(result.article.length).toBeGreaterThan(200);
    expect(result.article.textContent).toContain("Mostapha Ahidar");
    expect(result.article.textContent).toContain("NLCabs");
    expect(result.article.content).toContain("data-payless-dek");
    expect(result.article.textContent).toContain("lijdzaam toezien");
    expect(result.article.images.length).toBeGreaterThan(0);
    for (const image of result.article.images) {
      expect(image.src.startsWith("https://archive.is/R7Hqh/")).toBe(true);
    }
    expect(result.article.content).toContain(
      "cd7491fe77c9f1b5991e5175136f1931aa4c82d3"
    );
    expect(result.article.content).not.toContain(
      "Dit artikel is geschreven door"
    );
    expect(result.article.content).not.toContain("Lees meer");
    expect(result.article.content).not.toContain("Google-favoriet");
    expect(result.article.content).not.toContain("voorkeursbron");
    expect(result.article.content).not.toContain(
      "Stel ons in als voorkeursbron"
    );
    // Related cards after #article-content-bottom must not leak.
    expect(result.article.content).not.toContain("taxi-automaat");
    expect(result.article.content).not.toContain("handremmethode");
  });

  test("strips the Google preferred-source promo on every native host family", async () => {
    const paragraphs = Array.from(
      { length: 6 },
      (_, i) =>
        `<p>Paragraaf ${i} met genoeg tekst over Amsterdamse taxichauffeurs om Readability te overtuigen dat dit een echt artikel is.</p>`
    ).join("");

    const html = `<!DOCTYPE html><html><body><div id="CONTENT">
      <main id="main">
        <article id="article-content">
          <div id="main-content">
            <h1>Amsterdamse taxichauffeurs komen met een antwoord op Uber</h1>
            <a href="https://www.parool.nl/auteur/marc-kruyswijk/">Marc Kruyswijk</a>
            ${paragraphs}
            <section aria-label="Google voorkeursbron melding">
              <h2>Maak ons uw voorkeursbron</h2>
              <p>Stel ons in als voorkeursbron in Google, zodat onze artikelen daar vaker verschijnen.</p>
              <a href="https://www.google.com/preferences/source?q=example">Maak ons uw Google-favoriet</a>
            </section>
            ${paragraphs}
          </div>
        </article>
      </main>
    </div></body></html>`;

    for (const host of [
      "www.parool.nl",
      "www.telegraaf.nl",
      "www.quotenet.nl",
      "www.nt.nl",
      "www.ft.com",
    ]) {
      const result = await extractNativeArticle(html, {
        host,
        baseURL: "https://archive.is/test",
      });

      expect(result.status).toBe("ok");
      if (result.status !== "ok") return;

      expect(result.article.textContent).toContain("taxichauffeurs");
      expect(result.article.content).not.toContain("voorkeursbron");
      expect(result.article.content).not.toContain("Google-favoriet");
      expect(result.article.content).not.toContain("google.com/preferences");
    }
  });

  test("extracts the Quote (Hearst) fixture into a structured article", async () => {
    const html = readFixture("quotenet-jort-kelder.content.html");

    const result = await extractNativeArticle(html, {
      host: "www.quotenet.nl",
      baseURL: "https://archive.is/Wdu1v",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toContain("Jort Kelder");
    expect(result.article.title).toContain("Quote 500");
    expect(result.article.title).not.toMatch(/\|\s*Quote\s*$/i);
    expect(result.article.byline).toBe("Lotte Verheul");
    expect(result.article.length).toBeGreaterThan(200);
    // Dek after h1 must survive (Readability drops the header cluster).
    expect(result.article.content).toContain("data-payless-dek");
    expect(result.article.textContent).toContain("Heilige Huisjes");
    expect(result.article.textContent).toContain("loonkloof");
    expect(result.article.images.length).toBeGreaterThan(0);
    for (const image of result.article.images) {
      expect(image.src.startsWith("https://archive.is/Wdu1v/")).toBe(true);
    }
    expect(result.article.content).toContain(
      "8287cb4e03106f8f65119f6f0ad090ef90b8f1ce"
    );
    // Related list + shop promo must not leak; author bio may stay.
    expect(result.article.content).not.toContain("Lees ook");
    expect(result.article.content).not.toContain("abonnement.quotenet.nl");
    expect(result.article.content).not.toContain("piano-paywall");
    expect(result.article.content).toContain('data-payless-author="true"');
    expect(result.article.content).toMatch(/Lotte Verheul[\s\S]*chef online/i);
  });

  test("re-injects Quote dek and strips shop promo cards", async () => {
    const paragraphs = Array.from(
      { length: 6 },
      (_, i) =>
        `<p>Paragraaf ${i} met genoeg tekst over de Quote 500 om Readability te overtuigen dat dit een echt artikel is.</p>`
    ).join("");

    const html = `<!DOCTYPE html><html><body><div id="CONTENT">
      <main id="main-content">
        <h1>Jort Kelder: testkop over de Quote 500</h1>
        <div style="font-size:26px">Jort Kelder schopte tegen het heilige huisje van de loonkloof. Waar of niet waar?</div>
        <address><a href="https://www.quotenet.nl/author/219560/lotte-verheul/">Lotte Verheul</a></address>
        ${paragraphs}
        <div>
          <p>Bestelt u hier:</p>
          <a aria-label="Shop bij quotenet.nl Voor Top 100 Jonge miljonairs 2026" href="https://abonnement.quotenet.nl/selfmade">
            <img alt="Top 100 Jonge miljonairs 2026" src="/shop.jpg" />
          </a>
        </div>
        <h2>Lees ook</h2>
        <ul><li><a href="https://www.quotenet.nl/other/">Ander artikel over de Quote 500 mannen</a></li></ul>
      </main>
    </div></body></html>`;

    const result = await extractNativeArticle(html, {
      host: "www.quotenet.nl",
      baseURL: "https://archive.is/Wdu1v",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.byline).toBe("Lotte Verheul");
    expect(result.article.content).toContain("data-payless-dek");
    expect(result.article.textContent).toContain("heilige huisje");
    expect(result.article.content).not.toContain("abonnement.quotenet.nl");
    expect(result.article.content).not.toContain("shop.jpg");
    expect(result.article.content).not.toContain("Lees ook");
    expect(result.article.content).not.toContain("Ander artikel");
  });

  test("extracts the NT fixture into a structured article", async () => {
    const html = readFixture("nt-merwedebrug.content.html");

    const result = await extractNativeArticle(html, {
      host: "www.nt.nl",
      baseURL: "https://archive.is/0Esa5",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    // NT marks the headline as <h2>; the snapshot has no <h1> at all.
    expect(result.article.title).toBe(
      "Tientallen trucks negeren verbod op Merwedebrug en tikken 500 euro af"
    );
    expect(result.article.title).not.toMatch(/\|\s*NT\s*$/);
    // Byline is a bare mailto: link, name in <strong>, "Stuur een e-mail" beside it.
    expect(result.article.byline).toBe("Roel van der Maas");
    expect(result.article.length).toBeGreaterThan(200);
    expect(result.article.textContent).toContain("Rijkswaterstaat");
    expect(result.article.textContent).toContain("65.000 euro per uur");
    // Dek sits in the <header> cluster Readability drops.
    expect(result.article.content).toContain("data-payless-dek");
    expect(result.article.content).toContain("Wie met z’n truck");
    // Body subheads stay.
    expect(result.article.content).toContain("<h2>Niet voor niks</h2>");
    expect(result.article.images.length).toBeGreaterThan(0);
    for (const image of result.article.images) {
      expect(image.src.startsWith("https://archive.is/0Esa5/")).toBe(true);
    }
    expect(result.article.content).toContain(
      "f788f3b912188b82295c4db6c799fa5716bb4726"
    );
    // Subscription wall that ends the archived body must not leak.
    expect(result.article.content).not.toContain("Abonneer nu");
    expect(result.article.content).not.toContain("Kies uw abonnement");
    expect(result.article.content).not.toContain("gratis een artikel per maand");
    expect(result.article.content).not.toContain("ntlogin");
    // Related trail, inline "Lees ook" and share/topic chrome must not leak.
    expect(result.article.content).not.toContain("Overig nieuws");
    expect(result.article.content).not.toContain("Zeeuwse drankhandel");
    expect(result.article.content).not.toContain("Lees ook");
    expect(result.article.content).not.toContain("Onderwerpen");
    expect(result.article.content).not.toContain("WhatsApp");
  });

  test("extracts the NRC fixture into a structured article", async () => {
    const html = readFixture("nrc-voorlinden.content.html");

    const result = await extractNativeArticle(html, {
      host: "www.nrc.nl",
      baseURL: "https://archive.is/EwPA5",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toBe(
      "Iedereen wil kijken naar Fred, maar niet als beeldend kunstenaar bij museum Voorlinden"
    );
    expect(result.article.title).not.toMatch(/[|-]\s*NRC\s*$/);
    // The author anchor wraps a headshot and is dropped as a teaser, so the
    // byline comes off NRC's aria-labelled author/date list.
    expect(result.article.byline).toBe("Emma Vos");
    expect(result.article.length).toBeGreaterThan(200);
    expect(result.article.textContent).toContain("museum Voorlinden");
    expect(result.article.textContent).toContain("B&B vol Liefde");
    // Dek sits in its own header block, not beside the h1.
    expect(result.article.content).toContain("data-payless-dek");
    expect(result.article.content).toContain(
      "niet meewerken aan een expositie"
    );
    expect(result.article.content).toContain("<h2>Fred een hedendaags icoon?</h2>");
    // Lead is the 1024px hero, not the 44px author headshot beside it.
    expect(result.article.content).toContain(
      '<figure data-payless-lead="true"><img src="https://archive.is/EwPA5/365ee24b13d47c2dfacb6e93abe6a89d8fed1cee.webp"'
    );
    expect(result.article.images.length).toBeGreaterThan(0);
    for (const image of result.article.images) {
      expect(image.src.startsWith("https://archive.is/EwPA5/")).toBe(true);
    }
    expect(result.article.content).toContain(
      "7c535faef8a9065b31dc8c8a567f28462b092200"
    );
    // Kicker toggle-tip must not be mistaken for the dek.
    expect(result.article.content).not.toContain("Een terugkerende rubriek");
    // Header meta, util bar and the article > footer trails must not leak.
    expect(result.article.content).not.toContain("Gepubliceerd op");
    expect(result.article.content).not.toContain("Leestijd");
    expect(result.article.content).not.toContain("Geef cadeau");
    expect(result.article.content).not.toContain("Leeslijst");
    expect(result.article.content).not.toContain("Meer van Emma Vos");
    expect(result.article.content).not.toContain("culturele hoogtepunten");
  });

  test("extracts the SpoorPro fixture and strips the nested subscription wall", async () => {
    const html = readFixture("spoorpro-jantje-lacht.content.html");

    const result = await extractNativeArticle(html, {
      host: "www.spoorpro.nl",
      baseURL: "https://archive.is/RETqq",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toBe(
      "‘Jantje lacht, Jantje huilt’ in het spoorgoederenvervoer"
    );
    // The author box sits after the story's <article>, labelled "Auteur: …".
    expect(result.article.byline).toBe("Jeroen Baldwin");
    expect(result.article.textContent).toContain("Geef Tegengas");
    expect(result.article.textContent).toContain(
      "gekoppeld aan mensenrechtenschendingen"
    );
    expect(result.article.content).toContain(
      '<figure data-payless-lead="true"><img src="https://archive.is/RETqq/44e7350b44db6bc722dcb7efcd359f83abc46696.jpg"'
    );
    // The "Onderwerpen:" tag list must not be mistaken for the dek.
    expect(result.article.content).not.toContain("Onderwerpen");
    expect(result.article.content).not.toContain("spoorblokkade");
    // "Kies uw abonnement" sits in a sibling branch of the "Abonneer nu"
    // heading, so every chrome heading has to be cut, not just the first.
    expect(result.article.content).not.toContain("Abonneer nu");
    expect(result.article.content).not.toContain("Kies uw abonnement");
    expect(result.article.content).not.toContain("gratis lezen");
    expect(result.article.content).not.toContain("Meer nieuws");
    expect(result.article.content).not.toContain("Reageer ook");
    expect(result.article.content).not.toContain("WhatsApp");
  });

  test("takes a SpoorPro desk credit without an author link as the byline", async () => {
    const html = readFixture("spoorpro-kim-gevolgen.content.html");

    const result = await extractNativeArticle(html, {
      host: "www.spoorpro.nl",
      baseURL: "https://archive.is/Dpzte",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toBe(
      "KiM: gevolgen liberalisering van het spoor kunnen tientallen jaren aanhouden"
    );
    expect(result.article.byline).toBe("PMG Newsdesk/AM");
    expect(result.article.content).toContain("<h2>Oog hebben voor verliezers</h2>");
    expect(result.article.content).toContain("<h2>Flexibel en koersvast tegelijk</h2>");
    expect(result.article.textContent).toContain("onnodige bijsturing");
    expect(result.article.content).not.toContain("Kies uw abonnement");
    expect(result.article.content).not.toContain("Limburg ziet te veel");
  });

  test("promotes the NT h2 headline and strips the subscription wall", async () => {
    const paragraphs = Array.from(
      { length: 6 },
      (_, i) =>
        `<p>Alinea ${i} met genoeg tekst over het vrachtwagenverbod op de Merwedebrug om Readability te overtuigen.</p>`
    ).join("");

    const html = `<!DOCTYPE html><html><body><div id="CONTENT"><main id="main">
      <article>
        <header>
          <h2>Tientallen trucks negeren verbod op de Merwedebrug</h2>
          <div>rustiger dan normaal</div>
          <div>Wie met z’n truck over de Merwedebrug rijdt, krijgt sinds zaterdag een boete van maar liefst 500 euro.</div>
          <div>
            <a href="mailto:roel.van.der.maas@promedia.nl"><strong>Roel van der Maas</strong><span>Stuur een e-mail</span></a>
            <time datetime="2026-07-27T12:01:24">27 juli 2026 12:01</time>
          </div>
        </header>
        ${paragraphs}
        <div>
          <div>
            <h2>Abonneer nu voor toegang tot al het nieuws</h2>
            <p>Heeft u al een abonnement? <a href="https://www.nt.nl/ntlogin/">Log in</a>.</p>
          </div>
          <div>
            <h3>Kies uw abonnement</h3>
            <p>Digitaal, €39,50 per maand per gebruiker.</p>
          </div>
        </div>
      </article>
      <div id="loop-related-wegvervoer">
        <h2>Overig nieuws in "Wegvervoer"</h2>
        <article><a href="https://www.nt.nl/wegvervoer/other/">Vervoerders teleurgesteld in de overheid na afsluiten Merwedebrug</a></article>
      </div>
    </main></div></body></html>`;

    const result = await extractNativeArticle(html, {
      host: "www.nt.nl",
      baseURL: "https://archive.is/0Esa5",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toBe(
      "Tientallen trucks negeren verbod op de Merwedebrug"
    );
    expect(result.article.byline).toBe("Roel van der Maas");
    expect(result.article.content).not.toContain("Stuur een e-mail");
    expect(result.article.content).toContain("data-payless-dek");
    expect(result.article.textContent).toContain("maar liefst 500 euro");
    expect(result.article.content).not.toContain("Abonneer nu");
    expect(result.article.content).not.toContain("Kies uw abonnement");
    expect(result.article.content).not.toContain("ntlogin");
    expect(result.article.content).not.toContain("Overig nieuws");
    expect(result.article.content).not.toContain("Vervoerders teleurgesteld");
  });

  test("extracts the Telegraaf (Mediahuis) fixture into a structured article", async () => {
    const html = readFixture("telegraaf-gardameer.content.html");

    const result = await extractNativeArticle(html, {
      host: "www.telegraaf.nl",
      baseURL: "https://archive.ph/X1pCt",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.title).toContain("Gardameer");
    expect(result.article.length).toBeGreaterThan(200);
    expect(result.article.textContent).toContain("Gardameer");
    expect(result.article.images.length).toBeGreaterThan(0);
    // Hero image lives inside a <button> in the archive HTML — must survive.
    expect(
      result.article.images.some(
        (image) =>
          (image.alt || "").includes("Gardameer") ||
          (image.alt || "").includes("Desenzano") ||
          (image.alt || "").includes("Peschiera")
      )
    ).toBe(true);
    for (const image of result.article.images) {
      expect(image.src.startsWith("https://archive.ph/X1pCt/")).toBe(true);
    }
  });

  test("keeps Telegraaf hero images from buttons and drops related teasers", async () => {
    const paragraphs = Array.from(
      { length: 6 },
      (_, i) =>
        `<p>Paragraaf ${i} met genoeg tekst over de wedstrijd en de halftimeshow om Readability te overtuigen.</p>`
    ).join("");

    const html = `<!DOCTYPE html><html><body><div id="CONTENT"><main>
      <article>
        <h1>FIFA geeft uitsluitsel over duur halftimeshow tijdens finale WK 2026</h1>
        <figure>
          <button type="button">
            <img alt="Shakira treedt tijdens de halftimeshow op." sizes="(max-width: 479px) 100vw, 832px" src="/hero.jpg" />
          </button>
          <span>Shakira treedt tijdens de halftimeshow op. © Getty Images</span>
        </figure>
        ${paragraphs}
        <a href="https://www.telegraaf.nl/sport/other/158901000.html">
          <figure>
            <img alt="Gianni Infantino op het WK 2026." sizes="(max-width: 479px) 80px, 120px" src="/teaser.jpg" />
          </figure>
          <span>Een overweldigende meerderheid: ’Meer dan 200 landen stemden voor’</span>
        </a>
      </article>
    </main></div></body></html>`;

    const result = await extractNativeArticle(html, {
      host: "www.telegraaf.nl",
      baseURL: "https://archive.is/qiYpE",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.content).toContain("Shakira treedt tijdens de halftimeshow op.");
    expect(result.article.content).toContain('alt="Shakira treedt tijdens de halftimeshow op."');
    expect(result.article.content).toContain("hero.jpg");
    expect(result.article.content).not.toContain("Infantino");
    expect(result.article.content).not.toContain("teaser.jpg");
  });

  test("strips 'Hier staat ingevoegde content' embed placeholders", async () => {
    const paragraphs = Array.from(
      { length: 6 },
      (_, i) =>
        `<p>Dit is alinea nummer ${i} met genoeg tekst om Readability te overtuigen dat dit een echt artikel is en geen bijschrift.</p>`
    ).join("");

    const html = `<!DOCTYPE html><html><head><title>Fixture</title></head><body>
      <div id="CONTENT">
        <main>
          <article>
            <h1>Een testartikel met een ingevoegde content placeholder</h1>
            ${paragraphs}
            <div class="embed-consent">Hier staat ingevoegde content. Klik om te tonen.</div>
            ${paragraphs}
          </article>
        </main>
      </div>
    </body></html>`;

    const result = await extractNativeArticle(html, {
      host: "www.telegraaf.nl",
      baseURL: "https://archive.ph/test",
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.content).not.toContain("Hier staat ingevoegde content");
  });

  test("returns an error when #CONTENT is missing", async () => {
    const html = `<!DOCTYPE html><html><body><div id="not-content"><p>hello</p></div></body></html>`;

    const result = await extractNativeArticle(html, {
      host: "www.ad.nl",
      baseURL: "https://archive.is",
    });

    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.message).toContain("not found");
  });

  test("returns an error for content too short to be a real article", async () => {
    const html = `<!DOCTYPE html><html><body><div id="CONTENT"><article id="article-content"><h1>Hi</h1><p>Too short.</p></article></div></body></html>`;

    const result = await extractNativeArticle(html, {
      host: "www.ad.nl",
      baseURL: "https://archive.is",
    });

    expect(result.status).toBe("error");
  });

  test("returns an error for garbage HTML with no usable content", async () => {
    const html = `not even html`;

    const result = await extractNativeArticle(html, {
      host: "www.ad.nl",
      baseURL: "https://archive.is",
    });

    expect(result.status).toBe("error");
  });
});
