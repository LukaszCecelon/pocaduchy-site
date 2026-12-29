import React from 'react';
import Layout from '@theme/Layout';
import Head from '@docusaurus/Head';
import Link from '@docusaurus/Link';
import Okruszki from '@site/src/components/Okruszki';
import {SITE_URL} from '@site/src/lib/site';
import styles from './uslugi.module.css';
import uslugiData from '@site/content/uslugi.json';

const SERVICES = uslugiData.services;
const {meta, hero, przebieg, dowody, cta} = uslugiData;
const FAQ = uslugiData.faq || [];

// Tymczasowo prywatna skrzynka - podmienić na kontakt@pocaduchy.pl,
// gdy domena i poczta zostaną skonfigurowane.
const CONTACT_EMAIL = 'RA-Engineering@outlook.com';

// Szablon wiadomosci z content/uslugi.json (cta.mail): temat i linie tresci,
// zeby piszacy od razu wiedzial, co podac. Brak szablonu = goly adres.
function mailtoHref(mail) {
  const parametry = [];
  if (mail?.temat) parametry.push(`subject=${encodeURIComponent(mail.temat)}`);
  if (mail?.tresc?.length) {
    parametry.push(`body=${encodeURIComponent(mail.tresc.join('\r\n'))}`);
  }
  return `mailto:${CONTACT_EMAIL}${parametry.length ? `?${parametry.join('&')}` : ''}`;
}

// Dane strukturalne oferty - katalog usług, żeby wyszukiwarki i modele AI
// wiedziały, co konkretnie oferujemy i komu. Sekcja pytań idzie osobno jako
// FAQPage; jej treść jest widoczna na stronie, tak jak wymaga tego Google.
const USLUGI_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'ProfessionalService',
      '@id': `${SITE_URL}/uslugi/#uslugi`,
      name: 'poCADuchy - usługi konstrukcyjne',
      url: `${SITE_URL}/uslugi/`,
      email: CONTACT_EMAIL,
      image: `${SITE_URL}/img/og-pocaduchy.jpg`,
      parentOrganization: {'@id': `${SITE_URL}/#organizacja`},
      founder: {'@id': `${SITE_URL}/#lukasz`},
      areaServed: {'@type': 'Country', name: 'Polska'},
      // Miejscowosc jak na /o-mnie, bez ulicy: pytania typu „konstruktor
      // maszyn Podkarpacie” modele AI skladaja z adresu w danych.
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Mielec',
        addressRegion: 'podkarpackie',
        addressCountry: 'PL',
      },
      availableLanguage: 'pl',
      knowsAbout: [
        'projektowanie maszyn',
        'projektowanie stanowisk zrobotyzowanych',
        'chwytaki robotów',
        'dokumentacja wykonawcza',
        'automatyzacja produkcji',
        'druk 3D',
        'audyt dokumentacji konstrukcyjnej',
      ],
      description:
        'Projektowanie konstrukcji maszyn i elementów maszynowych w 3D wraz z dokumentacją wykonawczą, druk 3D prototypów oraz konsultacje i audyty dokumentacji konstrukcyjnej.',
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'Zakres usług',
        itemListElement: SERVICES.map((s) => ({
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            name: s.title,
            description: s.body,
            serviceType: s.items?.join(', '),
            provider: {'@id': `${SITE_URL}/#organizacja`},
          },
        })),
      },
    },
    ...(FAQ.length
      ? [
          {
            '@type': 'FAQPage',
            '@id': `${SITE_URL}/uslugi/#pytania`,
            mainEntity: FAQ.map((p) => ({
              '@type': 'Question',
              name: p.pytanie,
              acceptedAnswer: {'@type': 'Answer', text: p.odpowiedz},
            })),
          },
        ]
      : []),
  ],
};

// Sam adres pod przyciskiem. Przycisk otwiera program pocztowy, a kto czyta
// poczte w przegladarce, czesto go nie ma i po kliknieciu nic sie nie dzieje.
// Napis przycisku wraca po chwili do poczatkowego, zeby stare „Skopiowano”
// nie potwierdzalo proby, ktora sie nie udala.
function AdresDoSkopiowania({tekst, napisy}) {
  const [napis, setNapis] = React.useState('kopiuj');
  const adres = React.useRef(null);
  if (!tekst || !napisy.kopiuj) return null;

  async function skopiuj() {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setNapis('skopiowano');
    } catch {
      // Schowek zablokowany albo stara przegladarka: zaznaczamy adres.
      window.getSelection()?.selectAllChildren(adres.current);
      setNapis('zaznaczono');
    }
    setTimeout(() => setNapis('kopiuj'), 4000);
  }

  return (
    <p className={styles.ctaAdres}>
      {tekst} <strong ref={adres}>{CONTACT_EMAIL}</strong>{' '}
      <button
        type="button"
        onClick={skopiuj}
        data-zdarzenie="kontakt_kopiuj"
        data-miejsce="uslugi_kontakt"
        className={styles.ctaKopiuj}>
        <span aria-live="polite">{napisy[napis]}</span>
      </button>
    </p>
  );
}

export default function Uslugi() {
  return (
    <Layout
      title={meta.tytul}
      description={meta.opis}>
      <Head>
        <script type="application/ld+json">{JSON.stringify(USLUGI_JSON_LD)}</script>
      </Head>
      <div className={styles.wrap}>
        <Okruszki sciezka={[{nazwa: 'Usługi', url: '/uslugi'}]} />

        <div className={styles.intro}>
          <div className={styles.eyebrow}>
            <span className={styles.eyebrowBar} />
            <span>{hero.eyebrow}</span>
          </div>
          <h1 className={styles.title}>{hero.naglowek}</h1>
          <p className={styles.lead}>{hero.lead}</p>
          {hero.przycisk ? (
            <a
              href="#kontakt"
              data-zdarzenie="kontakt_przewin"
              data-miejsce="uslugi_hero"
              className={`${styles.heroButton} pc-cut`}>
              {hero.przycisk}
            </a>
          ) : null}
        </div>

        <div className={styles.grid}>
          {SERVICES.map((s, i) => (
            <div key={s.title} className={`${styles.card} pc-cut-card`}>
              <span className={styles.cardN}>{String(i + 1).padStart(2, '0')}</span>
              {/* h2, bo kazda usluga to osobna sekcja strony na rowni
                  z przebiegiem wspolpracy i dowodami nizej */}
              <h2 className={styles.cardTitle}>{s.title}</h2>
              <p className={styles.cardBody}>{s.body}</p>
              <div className={styles.divider} />
              <ul className={styles.list}>
                {s.items.map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {przebieg?.kroki?.length ? (
          <section className={styles.sekcja}>
            <h2 className={styles.h2}>{przebieg.naglowek}</h2>
            {przebieg.lead ? <p className={styles.sekcjaLead}>{przebieg.lead}</p> : null}
            <ol className={styles.kroki}>
              {przebieg.kroki.map((k, i) => (
                <li key={k.krok} className={styles.krok}>
                  <span className={styles.krokN}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div className={styles.krokCopy}>
                    <h3 className={styles.krokTytul}>{k.krok}</h3>
                    <p className={styles.krokTresc}>{k.tresc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        <section className={styles.sekcja}>
          <h2 className={styles.h2}>{dowody.naglowek}</h2>
          <p className={styles.sekcjaLead}>{dowody.lead}</p>
          <ul className={styles.dowody}>
            {dowody.pozycje.map((d) => (
              <li key={d.slug}>
                <Link to={`/blog/${d.slug}`}>{d.link}</Link> {d.reszta}
              </li>
            ))}
          </ul>
        </section>

        {FAQ.length ? (
          <section className={styles.sekcja}>
            <h2 className={styles.h2}>{uslugiData.faqNaglowek}</h2>
            <div className={styles.faqList}>
              {FAQ.map((p) => (
                <details key={p.pytanie} className={styles.faqItem}>
                  <summary className={styles.faqQ}>{p.pytanie}</summary>
                  <p className={styles.faqA}>{p.odpowiedz}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}
      </div>

      <div id="kontakt" className={styles.ctaBand}>
        <h2 className={styles.ctaTitle}>{cta.naglowek}</h2>
        <p className={styles.ctaBody}>{cta.tresc}</p>
        {cta.podpowiedzi?.length ? (
          <ul className={styles.ctaPodpowiedzi}>
            {cta.podpowiedzi.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
        <a
          href={mailtoHref(cta.mail)}
          data-miejsce="uslugi_kontakt"
          className={`${styles.ctaButton} pc-cut`}>
          {cta.przycisk}
        </a>
        <AdresDoSkopiowania
          tekst={cta.adres}
          napisy={{
            kopiuj: cta.kopiuj,
            skopiowano: cta.skopiowano,
            zaznaczono: cta.zaznaczono,
          }}
        />
      </div>
    </Layout>
  );
}
