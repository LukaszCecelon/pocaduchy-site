import React, {useEffect, useRef} from 'react';
import ReactMarkdown from 'react-markdown';
import GithubSlugger from 'github-slugger';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import useBaseUrl from '@docusaurus/useBaseUrl';
import {wymiaryObrazu} from '@site/src/lib/obrazy';
import {dobierzPierscien, listaSrednic} from '@site/src/lib/pierscienie/oblicz';
import WidokWalek from '@site/src/components/pierscienie/widok-walek.svg';
import WidokOtwor from '@site/src/components/pierscienie/widok-otwor.svg';
import pozycje from '@site/src/components/pierscienie/pozycje.json';
import {GWINTY, DLUGOSC_GWINTU, dlugoscGwintu} from '@site/src/lib/gwinty/dane';
import {GRUPY as GRUPY_CHR, procesyGrupy, pelnaNazwa} from '@site/src/lib/chropowatosc/dane';
import {dane as oringi, wierszePrzekrojow, fazowaniePrzyjete} from '@site/src/lib/oringi/oblicz';
import styles from './BlockRenderer.module.css';

const ALIGN_CLASS = {
  lewo: 'obrazLewo',
  prawo: 'obrazPrawo',
  srodek: 'obrazSrodek',
  'pelna-szerokosc': 'obrazPelny',
};

// Linki zewnętrzne otwieramy w nowej karcie, żeby czytelnik nie tracił
// artykułu; rel chroni przed dostępem do window.opener.
const MD_COMPONENTS = {
  a({href = '', children, ...props}) {
    const zewnetrzny = /^https?:\/\//i.test(href);
    return (
      <a
        href={href}
        {...(zewnetrzny ? {target: '_blank', rel: 'noopener noreferrer'} : {})}
        {...props}>
        {children}
      </a>
    );
  },
};

const imageSizeAttrs = wymiaryObrazu;

// Kotwice przy srodtytulach. Dzieki nim da sie linkowac do konkretnej
// odpowiedzi w dlugim artykule, a Google i wyszukiwarki AI moga wskazac
// wprost sekcje. Slugger jest jeden na caly artykul, bo tekst jest
// rozbity na wiele blokow i te same naglowki moga sie powtorzyc.
// Identyfikatory sa ASCII, zeby adres z kotwica nie puchl od kodowania.
const SluggerContext = React.createContext(null);

function tekstWezla(wezel) {
  if (wezel == null || typeof wezel === 'boolean') return '';
  if (typeof wezel === 'string' || typeof wezel === 'number') return String(wezel);
  if (Array.isArray(wezel)) return wezel.map(tekstWezla).join('');
  return tekstWezla(wezel.props?.children);
}

function kotwica(slugger, children) {
  const ascii = tekstWezla(children)
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return slugger ? slugger.slug(ascii) : undefined;
}

function Naglowek({poziom, children, node, ...props}) {
  const slugger = React.useContext(SluggerContext);
  const Tag = `h${poziom}`;
  return (
    <Tag id={kotwica(slugger, children)} {...props}>
      {children}
    </Tag>
  );
}

const MD_TEKST = {
  ...MD_COMPONENTS,
  h2: (p) => <Naglowek poziom={2} {...p} />,
  h3: (p) => <Naglowek poziom={3} {...p} />,
};

function TekstBlock({body}) {
  return (
    <div className={styles.tekst}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={MD_TEKST}>
        {body}
      </ReactMarkdown>
    </div>
  );
}

function ObrazBlock({src, podpis, alt, wyrownanie, priorytet}) {
  const url = useBaseUrl(src);
  const alignClass = styles[ALIGN_CLASS[wyrownanie]] || styles.obrazSrodek;
  const sizeAttrs = imageSizeAttrs(src);
  return (
    <figure className={`${styles.obraz} ${alignClass}`}>
      {/* alt: opis dla czytników ekranu i wyszukiwarek — niezależny od
          widocznego podpisu (obraz może mieć opis bez podpisu pod spodem) */}
      <img
        src={url}
        alt={alt || podpis || ''}
        loading={priorytet ? 'eager' : 'lazy'}
        fetchPriority={priorytet ? 'high' : undefined}
        {...sizeAttrs}
      />
      {podpis ? <figcaption className={styles.podpis}>{podpis}</figcaption> : null}
    </figure>
  );
}

function RysunekBlock({svg, podpis}) {
  if (!svg) return null;

  return (
    <figure className={styles.rysunek}>
      {/* SVG pochodzi wyłącznie z naszego CMS-a/repo, czyli z zaufanego źródła. */}
      <div dangerouslySetInnerHTML={{__html: svg}} />
      {podpis ? <figcaption className={styles.podpis}>{podpis}</figcaption> : null}
    </figure>
  );
}

function GaleriaImage({src, alt}) {
  const url = useBaseUrl(src);
  const sizeAttrs = imageSizeAttrs(src);
  return (
    <img
      src={url}
      alt={alt || ''}
      loading="lazy"
      className={styles.galeriaImg}
      {...sizeAttrs}
    />
  );
}

function GaleriaBlock({zdjecia, obrazy}) {
  // Zdjecia moga byc lista adresow albo lista obiektow {src, alt}. Druga
  // postac jest lepsza, bo niesie opis dla czytnikow ekranu, ale pierwsza
  // zostaje: uzywaja jej starsze artykuly.
  const items = Array.isArray(obrazy) ? obrazy : Array.isArray(zdjecia) ? zdjecia : [];
  return (
    <div className={styles.galeria}>
      {items.map((it, i) => {
        const src = typeof it === 'string' ? it : it.src;
        const alt = typeof it === 'string' ? '' : it.alt;
        return <GaleriaImage key={`${src}-${i}`} src={src} alt={alt} />;
      })}
    </div>
  );
}

// Krotkie nagrania z warsztatu i z ekranu CAD. Sa czescia argumentacji
// artykulu, nie ozdoba, wiec traktujemy je jak obraz: w ramce, z podpisem.
function WideoBlock({src, poster, podpis, petla}) {
  const url = useBaseUrl(src);
  const posterUrl = useBaseUrl(poster || '');
  const posterSizeAttrs = imageSizeAttrs(poster);

  // Domyslnie nagranie zachowuje sie jak animowany gif: leci w kolko, bez
  // dzwieku, samo z siebie. Wystarczy podac petla: false, zeby czytelnik
  // musial je uruchomic.
  //
  // Wyjatek: czytelnik, ktory w systemie prosil o ograniczenie animacji,
  // dostaje nagranie zatrzymane. Samo CSS tego nie zalatwi, bo autoodtwarzanie
  // jest atrybutem, nie stylem.
  const [ograniczRuch, setOgraniczRuch] = React.useState(false);
  React.useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)');
    setOgraniczRuch(q.matches);
    const zmiana = (e) => setOgraniczRuch(e.matches);
    q.addEventListener('change', zmiana);
    return () => q.removeEventListener('change', zmiana);
  }, []);

  const wPetli = petla !== false && !ograniczRuch;

  return (
    <figure className={styles.wideo}>
      <video
        src={url}
        poster={poster ? posterUrl : undefined}
        {...posterSizeAttrs}
        controls
        muted={wPetli}
        loop={wPetli}
        autoPlay={wPetli}
        playsInline
        preload={wPetli ? 'auto' : 'metadata'}
      />
      {podpis ? <figcaption className={styles.podpis}>{podpis}</figcaption> : null}
    </figure>
  );
}

// Plik do pobrania: materiał źródłowy, ściągawka na biurko, karta katalogowa.
// Nie jest to zwykły link w tekście, bo pobranie pliku to osobna decyzja
// czytelnika i ma prawo wyglądać jak osobna decyzja.
function PlikBlock({src, tytul, opis, format, waga}) {
  const url = useBaseUrl(src);
  const szczegoly = [format, waga].filter(Boolean).join(', ');

  return (
    <a href={url} download className={`${styles.plik} pc-cut-card`}>
      <span className={styles.plikIkona} aria-hidden="true">↓</span>
      <span className={styles.plikTresc}>
        <span className={styles.plikTytul}>{tytul}</span>
        {opis ? <span className={styles.plikOpis}>{opis}</span> : null}
      </span>
      {szczegoly ? <span className={styles.plikMeta}>{szczegoly}</span> : null}
    </a>
  );
}

// Osadzone narzedzie HTML z tej samej domeny (np. kalkulator dolaczony do
// artykulu w /pliki/). Ramka dopasowuje wysokosc do tresci, wiec czytelnik
// nie ma drugiego paska przewijania. Gdyby dokument byl z innej domeny,
// zostaje stala wysokosc i wlasne przewijanie ramki. Link pod ramka otwiera
// narzedzie na calym ekranie i dziala tez bez JavaScriptu.
function OsadzenieBlock({src, tytul, kotwica, wysokosc, linkTekst}) {
  const url = useBaseUrl(src);
  const ramkaRef = useRef(null);

  useEffect(() => {
    const ramka = ramkaRef.current;
    if (!ramka) return undefined;
    const stala = `${wysokosc || 900}px`;
    let obserwator = null;
    const dopasuj = () => {
      let dok = null;
      try {
        dok = ramka.contentDocument;
      } catch (e) {
        dok = null;
      }
      // Brak dostepu (inna domena): stala wysokosc i wlasne przewijanie.
      if (!dok) {
        ramka.style.height = stala;
        return;
      }
      // Poczatkowy pusty dokument ramki: czekamy na zdarzenie load.
      if (dok.URL === 'about:blank' || dok.readyState === 'loading') return;
      const obszar = dok.querySelector('main') || dok.body;
      if (!obszar || !dok.defaultView) return;
      const okno = dok.defaultView;
      let wzrosty = [];
      const ustaw = () => {
        // Dolna krawedz tresci liczona od gory dokumentu plus dolny margines
        // body: obejmuje marginesy i wszystko, co stoi nad <main>.
        const dol = obszar.getBoundingClientRect().bottom + okno.scrollY;
        const margines = parseFloat(okno.getComputedStyle(dok.body).marginBottom) || 0;
        const nowa = Math.ceil(dol + margines);
        const teraz = parseFloat(ramka.style.height) || 0;
        if (!(nowa > 0) || Math.abs(nowa - teraz) < 2) return;
        // Bezpiecznik: tresc zalezna od wysokosci ramki (np. min-height: 100vh
        // z paddingiem) rosnie przy kazdym pomiarze. Kilka wzrostow z rzedu
        // w ciagu sekundy, bez zadnego zmniejszenia = petla, wiec wracamy do
        // stalej wysokosci i przestajemy obserwowac. Zwykla obsluga narzedzia
        // (opis raz dluzszy, raz krotszy) zeruje licznik przy kazdym spadku.
        const czas = Date.now();
        if (nowa > teraz) {
          wzrosty = wzrosty.filter((t) => czas - t < 1000).concat(czas);
          if (wzrosty.length > 5) {
            if (obserwator) obserwator.disconnect();
            ramka.style.height = stala;
            return;
          }
        } else {
          wzrosty = [];
        }
        ramka.style.height = `${nowa}px`;
      };
      if (obserwator) obserwator.disconnect();
      if (typeof ResizeObserver === 'function') {
        obserwator = new ResizeObserver(ustaw);
        obserwator.observe(obszar);
      }
      ustaw();
    };
    ramka.addEventListener('load', dopasuj);
    dopasuj();
    return () => {
      ramka.removeEventListener('load', dopasuj);
      if (obserwator) obserwator.disconnect();
    };
  }, [wysokosc]);

  return (
    <div id={kotwica || undefined} className={styles.osadzenie}>
      <iframe
        ref={ramkaRef}
        src={url}
        title={tytul}
        className={styles.osadzenieRamka}
        style={{height: `${wysokosc || 900}px`}}
      />
      {linkTekst ? (
        <a href={url} className={styles.osadzenieLink}>
          {linkTekst}
        </a>
      ) : null}
    </div>
  );
}

function TabelaBlock({markdown}) {
  return (
    <div className={styles.tabela}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
    </div>
  );
}

function WzorBlock({latex}) {
  return (
    <div className={styles.wzor}>
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
        {`$$${latex || ''}$$`}
      </ReactMarkdown>
    </div>
  );
}




/**
 * Numerowanie przypisow do tabel z danymi.
 *
 * Zastrzezenie do liczby musi byc czescia tekstu strony, a nie dymkiem po
 * najechaniu myszka. Dymek widzi tylko czlowiek z mysza: nie widzi go czytnik
 * ekranu, uzytkownik klawiatury, telefon ani model jezykowy, ktory nasza tabele
 * cytuje. A to wlasnie zastrzezenie decyduje, czy liczba znaczy to, co sie
 * wydaje.
 *
 * Powtarzajace sie zastrzezenie dostaje jeden numer, bo to jest jedno
 * zastrzezenie dotyczace wielu wierszy, a nie kilka roznych.
 */
function numerujPrzypisy(teksty) {
  const kolejnosc = [];
  for (const t of teksty) {
    if (t && !kolejnosc.includes(t)) kolejnosc.push(t);
  }
  return {
    numer: (t) => (t ? kolejnosc.indexOf(t) + 1 : null),
    lista: kolejnosc,
  };
}

function OdnosnikPrzypisu({numer, prefiks}) {
  if (!numer) return null;
  return (
    <sup className={styles.odnosnikPrzypisu}>
      <a href={`#${prefiks}-przypis-${numer}`} aria-label={`Zastrzeżenie ${numer}`}>
        {numer}
      </a>
    </sup>
  );
}

function ListaPrzypisow({lista, prefiks}) {
  if (lista.length === 0) return null;
  return (
    <ol className={styles.przypisy}>
      {lista.map((tekst, i) => (
        <li key={tekst} id={`${prefiks}-przypis-${i + 1}`}>
          {tekst}
        </li>
      ))}
    </ol>
  );
}

const WIDOKI_ROWKA = {walek: WidokWalek, otwor: WidokOtwor};

// Etykieta zaczepiona za rog pola tekstowego z oryginalnego rysunku, a nie za
// srodek. Rosnie w strone wolnego miejsca, wiec nie wchodzi na linie wymiarowa
// ani na groty strzalek. Ten sam mechanizm co w kalkulatorze.
function EtykietaRowka({zaczep, children}) {
  return (
    <div
      className={`${styles.etRowka} ${styles[zaczep.typ]}`}
      style={{left: `${zaczep.x}%`, top: `${zaczep.y}%`}}>
      {children}
    </div>
  );
}

/**
 * Schemat rowka z oznaczeniami zamiast liczb. Rysunek jest tym samym plikiem,
 * ktorego uzywa kalkulator, wiec tabela, narzedzie i przekroj pokazuja te sama
 * geometrie. Glebokosci t nie opisujemy na rysunku, bo oryginal nie ma dla niej
 * linii wymiarowej, a dorysowywanie jej byloby juz zmyslaniem cudzego rysunku.
 */
function SchematRowka({typ}) {
  const Widok = WIDOKI_ROWKA[typ];
  const zaczepy = pozycje[typ].zaczepy;
  const element = typ === 'walek' ? 'wałka' : 'otworu';

  return (
    <div className={styles.plotnoRowka}>
      <Widok
        className={styles.cadRowka}
        role="img"
        aria-label={`Przekrój rowka pod pierścień osadczy w ${element} z oznaczeniami wymiarów`}
      />
      <EtykietaRowka zaczep={zaczepy.d1}>
        <span className={styles.etGlowna}>⌀d1</span>
      </EtykietaRowka>
      <EtykietaRowka zaczep={zaczepy.d2}>
        <span className={styles.etGlowna}>⌀d2</span>
      </EtykietaRowka>
      <EtykietaRowka zaczep={zaczepy.m}>
        <span className={styles.etGlowna}>m</span>
      </EtykietaRowka>
      <EtykietaRowka zaczep={zaczepy.n}>
        <span className={styles.etGlowna}>n</span>
      </EtykietaRowka>
    </div>
  );
}

// Opis oznaczen pod schematem. Odpowiada na pytanie, ktorej srednicy dotyczy
// ktory wymiar. Kazda pozycja ma opis pelny i skrot: na duzym ekranie widac
// pelny, na malym skrot, zeby panel nie zjadal wysokosci potrzebnej na tabele.
// Grubosc s nie wystepuje na schemacie, ale jest kolumna tabeli, wiec musi tu byc.
function LegendaRowka({typ}) {
  const walek = typ === 'walek';
  const pozycjeLegendy = [
    ['d1', walek ? 'średnica wałka, czyli wymiar, pod który dobierasz pierścień' : 'średnica otworu, czyli wymiar gniazda w korpusie albo piaście',
      walek ? 'średnica wałka' : 'średnica otworu'],
    ['s', 'nominalna grubość pierścienia, wymiar samego pierścienia, a nie rowka', 'grubość pierścienia'],
    ['d2', walek ? 'średnica rowka, mniejsza od d1, bo rowek jest podtoczeniem' : 'średnica rowka, większa od d1, bo rowek jest wybraniem w otworze',
      'średnica rowka'],
    ['m', 'szerokość rowka w klasie H13', 'szerokość rowka'],
    ['t', walek ? 'głębokość rowka, czyli (d1 - d2) / 2' : 'głębokość rowka, czyli (d2 - d1) / 2', 'głębokość rowka'],
    ['n', 'najmniejsza dopuszczalna odległość rowka od czoła detalu', 'od czoła detalu'],
  ];
  return (
    <dl className={styles.legendaRowka}>
      {pozycjeLegendy.map(([symbol, opis, skrot]) => (
        <div key={symbol}>
          <dt>{symbol}</dt>
          <dd>
            <span className={styles.legendaOpisPelny}>{opis}</span>
            <span className={styles.legendaOpisSkrot} aria-hidden="true">
              {skrot}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

// Liczby na rysunku warsztatowym pisze sie z przecinkiem, bez zer na koncu.
function pl(x) {
  return String(Math.round(x * 1000) / 1000).replace('.', ',');
}

/**
 * Tablica rowkow pod pierscienie osadcze, liczona z tego samego zrodla co
 * kalkulator. Recznie przepisana tabela rozjechalaby sie z narzedziem przy
 * pierwszej poprawce danych, a tutaj rozjazd jest niemozliwy.
 */
function TabelaPierscieniBlock({typ = 'walek', podpis}) {
  const wiersze = listaSrednic(typ).map((d1) => {
    const w = dobierzPierscien({typ, srednica: d1});
    return {d1, w};
  });
  const norma = typ === 'walek' ? 'DIN 471' : 'DIN 472';
  const element = typ === 'walek' ? 'wałka' : 'otworu';

  return (
    <figure className={styles.tabelaPierscieni}>
      <div className={styles.odniesienieRowka}>
        <SchematRowka typ={typ} />
        <LegendaRowka typ={typ} />
      </div>
      <div className={styles.tabelaPierscieniWrap}>
        <table>
          <caption className={styles.tabelaPierscieniCaption}>
            {norma}: wymiary rowka w funkcji średnicy {element}. Wszystkie
            wartości w milimetrach. d1 to średnica {element}, s grubość
            pierścienia, d2 średnica dna rowka, m szerokość rowka, t głębokość,
            n minimalna odległość od czoła.
          </caption>
          <thead>
            <tr>
              {/* Jednostka w kazdym naglowku, zeby wiersz dalo sie zacytowac
                  bez podpisu pod tabela. */}
              <th scope="col">d1 [mm]</th>
              <th scope="col">s [mm]</th>
              <th scope="col">d2 [mm]</th>
              <th scope="col">m [mm]</th>
              <th scope="col">t [mm]</th>
              <th scope="col">n [mm]</th>
            </tr>
          </thead>
          <tbody>
            {wiersze.map(({d1, w}) => (
              <tr key={d1}>
                <th scope="row">{pl(d1)}</th>
                <td>{pl(w.pierscien.s)}</td>
                <td>
                  {pl(w.rowek.d2)} <span className={styles.klasaTol}>{w.rowek.d2Klasa}</span>
                </td>
                <td>
                  {pl(w.rowek.m)} <span className={styles.klasaTol}>H13</span>
                </td>
                <td>{pl(w.rowek.glebokosc)}</td>
                <td>{pl(w.rowek.n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption className={styles.tabelaPierscieniPodpis}>
        {podpis ||
          `Wszystkie wymiary w milimetrach, przy d2 i m razem z klasą tolerancji. d1 to średnica ${element}, d2 średnica rowka, m jego szerokość, t głębokość, n minimalna odległość od czoła.`}
      </figcaption>
    </figure>
  );
}


/**
 * Tablica gwintow metrycznych. Skoki i wymiary pod klucz ida z danych,
 * a dlugosc gwintu liczy sie ze wzoru, bo w DIN 931 to jest wzor, a nie
 * tablica: 2d plus 6, 12 albo 25 zaleznie od dlugosci calej sruby.
 */
function TabelaGwintowBlock({podpis}) {
  const prefiks = 'gwint';
  const wszystkie = [];
  for (const g of GWINTY) {
    wszystkie.push(g.pUwaga);
    if (g.pdUwagi) for (const skok of g.pd) wszystkie.push(g.pdUwagi[skok]);
    wszystkie.push(g.kUwaga);
  }
  const przypisy = numerujPrzypisy(wszystkie);
  const odnosnik = (tekst) =>
    tekst ? <OdnosnikPrzypisu numer={przypisy.numer(tekst)} prefiks={prefiks} /> : null;

  return (
    <figure className={styles.tabelaPierscieni}>
      <div className={styles.tabelaPierscieniWrap}>
        <table className={styles.tabelaGwintow}>
          <caption className={styles.tabelaPierscieniCaption}>
            Gwint metryczny: skok, długość gwintu śruby i wymiar pod klucz.
            Wszystkie wartości w milimetrach.
          </caption>
          <thead>
            <tr>
              <th scope="col" rowSpan={2}>M</th>
              <th scope="col" rowSpan={2}>wybór</th>
              <th scope="col" colSpan={2}>Skok gwintu [mm]</th>
              <th scope="col" colSpan={3}>Długość gwintu b [mm], DIN 931</th>
              <th scope="col" rowSpan={2}>Klucz [mm]</th>
            </tr>
            <tr>
              <th scope="col">zwykły</th>
              <th scope="col">drobnozwojny</th>
              {DLUGOSC_GWINTU.map((p) => (
                <th key={p.id} scope="col">
                  {p.opis}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GWINTY.map((g) => (
              <tr key={g.d}>
                <th scope="row">M{pl(g.d)}</th>
                <td className={styles.wybor}>{g.w}</td>
                <td>
                  {pl(g.p)}
                  {odnosnik(g.pUwaga)}
                </td>
                <td>
                  {g.pd.map((skok, i) => (
                    <React.Fragment key={skok}>
                      {i > 0 ? ' / ' : ''}
                      {pl(skok)}
                      {odnosnik(g.pdUwagi && g.pdUwagi[skok])}
                    </React.Fragment>
                  ))}
                </td>
                {DLUGOSC_GWINTU.map((p) => {
                  const b = dlugoscGwintu(g.d, p.id);
                  return <td key={p.id}>{b === null ? '–' : pl(b)}</td>;
                })}
                <td>
                  {g.k === undefined ? (
                    '–'
                  ) : (
                    <>
                      {pl(g.k)}
                      {odnosnik(g.kUwaga)}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Przypisy stoja poza przewijakiem. W srodku znikalyby z ekranu
          dokladnie wtedy, gdy ktos przesuwa tabele, zeby odczytac wartosc,
          do ktorej sie odnosza. */}
      <ListaPrzypisow lista={przypisy.lista} prefiks={prefiks} />
      <figcaption className={styles.tabelaPierscieniPodpis}>
        {podpis ||
          'Wszystkie wymiary w milimetrach. Kąt zarysu gwintu metrycznego wynosi 60 stopni. Kolumna wyboru to kolejność z ISO 261: średnice pierwszego wyboru mają najlepszą dostępność śrub, gwintowników i sprawdzianów. Kreska w długości gwintu znaczy, że gwint byłby dłuższy od samej śruby albo że w tej średnicy nie ma śruby z łbem sześciokątnym. Długość gwintu jest wartością znormalizowaną, a nie deklaracją, że taka śruba leży na magazynie. Numer przy wartości odsyła do zastrzeżenia pod tabelą.'}
      </figcaption>
    </figure>
  );
}


/**
 * Tablica chropowatosci osiaganej roznymi metodami obrobki.
 *
 * Dwie osobne tabele, Ra u gory. Dwa powody, oba merytoryczne:
 *
 * 1. Na rysunku prawie zawsze pisze sie Ra, wiec Rz jest informacja
 *    drugoplanowa i nie ma po co konkurowac o pierwsza kolumne.
 * 2. Zakresy Ra i Rz pochodza z niezaleznych zestawien i nie opisuja tej samej
 *    probki. Postawione obok siebie w jednym wierszu az sie prosza, zeby ktos
 *    podzielil jedno przez drugie. Rozdzielone nie prosza sie o nic.
 *
 * Efekt uboczny jest taki, ze cztery kolumny miesczą sie na telefonie bez
 * przewijania w bok, czego siedem nie robilo.
 */
function TabelaJednegoParametru({parametr, tytul}) {
  const prefiks = `chr-${parametr}`;
  // Przypisy numerujemy przed rysowaniem, zeby numer w komorce zgadzal sie
  // z numerem na liscie pod tabela niezaleznie od kolejnosci renderowania.
  const wszystkie = [];
  for (const g of GRUPY_CHR) {
    for (const proc of procesyGrupy(g.id)) {
      for (const koniec of ['min', 'zakres', 'max']) {
        wszystkie.push(proc.uwagi && proc.uwagi[`${parametr}.${koniec}`]);
      }
    }
  }
  const przypisy = numerujPrzypisy(wszystkie);

  const odnosnik = (p, klucz) =>
    p.uwagi && p.uwagi[klucz] ? (
      <OdnosnikPrzypisu numer={przypisy.numer(p.uwagi[klucz])} prefiks={prefiks} />
    ) : null;

  const kom = (p, w, klucz, pole) => (
    <>
      {w[pole] === null ? '\u2013' : pl(w[pole])}
      {odnosnik(p, klucz)}
    </>
  );

  // Wielokropek zamiast slowa "do": w waskiej kolumnie kazdy znak sie liczy,
  // a taki zapis zakresu i tak jest w tablicach warsztatowych standardem.
  const zakres = (p, w, klucz) => (
    <>
      {w.od === w.do ? pl(w.od) : `${pl(w.od)}\u2026${pl(w.do)}`}
      {odnosnik(p, klucz)}
    </>
  );

  // Przypisy poza przewijakiem, z tego samego powodu co przy gwintach.
  return (
    <>
      <div className={styles.tabelaPierscieniWrap}>
      <table className={styles.tabelaChropowatosci}>
        <caption className={styles.tabelaPierscieniCaption}>{tytul}</caption>
        <thead>
          <tr>
            <th scope="col">Metoda obróbki</th>
            <th scope="col">granica</th>
            <th scope="col">zakres</th>
            <th scope="col">zgrubnie</th>
          </tr>
        </thead>
        {GRUPY_CHR.map((g) => (
          <tbody key={g.id}>
            <tr>
              <th scope="colgroup" colSpan={4} className={styles.grupaChropowatosci}>
                {g.nazwa}
              </th>
            </tr>
            {procesyGrupy(g.id).map((p) => {
              const w = p[parametr];
              return (
                <tr key={pelnaNazwa(p)}>
                  <th scope="row">{pelnaNazwa(p)}</th>
                  <td>{kom(p, w, `${parametr}.min`, 'min')}</td>
                  <td>{zakres(p, w, `${parametr}.zakres`)}</td>
                  <td>{kom(p, w, `${parametr}.max`, 'max')}</td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
      </div>
      <ListaPrzypisow lista={przypisy.lista} prefiks={prefiks} />
    </>
  );
}

function TabelaChropowatosciBlock({podpis}) {
  return (
    <figure className={styles.tabelaPierscieni}>
      <TabelaJednegoParametru
        parametr="ra"
        tytul="Ra osiągane metodami obróbki [µm]"
      />
      <p className={styles.miedzyTabelami}>
        Poniżej to samo w Rz. To osobne zestawienie, a nie przeliczenie tego,
        co wyżej.
      </p>
      <TabelaJednegoParametru
        parametr="rz"
        tytul="Rz osiągane metodami obróbki [µm]"
      />
      <figcaption className={styles.tabelaPierscieniPodpis}>
        {podpis ||
          'Wartości w mikrometrach. Granica to wartość osiągalna przy dobranym narzędziu i parametrach, zakres to wynik spotykany bez zabiegów specjalnych, zgrubnie to druga granica z zestawień. To nie są trzy klasy normowe. Kreska znaczy, że źródło nie podaje wartości, a nie że wynosi ona zero. Obie tabele zebrano niezależnie, więc wiersz z jednej nie jest przeliczeniem wiersza z drugiej. Numer przy wartości odsyła do zastrzeżenia pod tabelą.'}
      </figcaption>
    </figure>
  );
}

/**
 * Tablice rowkow pod O-ringi, liczone z src/lib/oringi/dane.json: tego
 * samego pliku, z ktorego czyta kalkulator i generator Worda. Kolumny
 * i podzial na tablice sa takie same jak w Wordzie, ktory akceptuje Lukasz
 * (scripts/eksport-do-word.py, tabela_oringow), wiec odeslane poprawki liczb
 * ida do jednego miejsca.
 */

// Wymiary rowkow pisze sie na rysunku z ta sama liczba miejsc: 2,00, a nie 2.
// pl() obcina zera, co przy glebokosci gniazda wygladaloby jak blad odczytu.
function stale(x, miejsca = 2) {
  if (x === null || x === undefined) return '–';
  if (Array.isArray(x)) return x.map((v) => stale(v, miejsca)).join('-');
  return x.toFixed(miejsca).replace('.', ',');
}

const sciskTekst = (d2, t) => (t === null ? '–' : `${stale(((d2 - t) / d2) * 100, 1)}%`);

// Kolejnosc producentow w komorkach porownania: Trelleborg, COG, Parker.
const PRODUCENCI = ['T', 'C', 'P'];

function specTablicyOringow(wariant) {
  const tol = oringi.przekroje.tolerancje;
  const wiersze = wierszePrzekrojow();
  const h = (t, opcje = {}) => ({t, ...opcje});

  if (wariant === 'promieniowy') {
    return {
      tytul: 'Rowek promieniowy: głębokość, szerokość i ścisk',
      szeroka: true,
      kolumny: 9,
      naglowek: [
        [
          h('d2 [mm]', {rs: 2}),
          h('ISO 3601-1 [mm]', {rs: 2}),
          h('tol. d2 [mm]', {rs: 2}),
          h('statycznie', {cs: 2}),
          h('dynamicznie', {cs: 2}),
          h(`b1 (${tol.b1}) [mm]`, {rs: 2}),
          h('r [mm]', {rs: 2}),
        ],
        [h('t [mm]'), h('ścisk'), h('t [mm]'), h('ścisk')],
      ],
      grupy: [
        {
          wiersze: wiersze.map((r) => [
            stale(r.d2),
            stale(r.iso),
            r.tolD2 === null ? '–' : `±${stale(r.tolD2)}`,
            stale(r.tStat),
            sciskTekst(r.d2, r.tStat),
            stale(r.tDyn),
            sciskTekst(r.d2, r.tDyn),
            stale(r.b1),
            stale(r.r, 1),
          ]),
        },
      ],
      podpis:
        'Źródło: Trelleborg, rozdział B.2.7, tolerancje przekroju d2 według ISO 3601-1, klasa B (tab. 26). Wymiary w milimetrach. t to głębokość od dna rowka do powierzchni współpracującej, razem ze szczeliną, b1 szerokość rowka, r promień dna. Ścisk policzony z nominałów jako (d2 - t) / d2, bez rozciągnięcia i bez pęcznienia. Kolumna ISO 3601-1 to metryczny odpowiednik przekroju, jeśli istnieje.',
    };
  }

  if (wariant === 'czolowy') {
    return {
      tytul: 'Rowek czołowy: głębokość, szerokość i ścisk',
      kolumny: 5,
      naglowek: [
        [
          h('d2 [mm]'),
          h(`h (${tol.h}) [mm]`),
          h('ścisk'),
          h(`b4 (${tol.b4}) [mm]`),
          h('r [mm]'),
        ],
      ],
      grupy: [
        {
          wiersze: wiersze.map((r) => [
            stale(r.d2),
            stale(r.h),
            sciskTekst(r.d2, r.h),
            stale(r.b4),
            stale(r.r, 1),
          ]),
        },
      ],
      podpis:
        'Źródło: Trelleborg, rozdział B.2.7. Wymiary w milimetrach. h to głębokość rowka, taka sama jak statyczne t w rowku promieniowym, b4 szerokość rowka, r promień dna. Ścisk policzony z nominałów jako (d2 - h) / d2.',
    };
  }

  if (wariant === 'porownanie') {
    const pola = [
      ['tStat', 't stat.'],
      ['tDyn', 't dyn. hydr.'],
      ['b1', 'b1'],
      ['h', 'h'],
      ['b4', 'b4'],
    ];
    const zrodla = Object.values(oringi.zrodla)
      .map((z) => `${z.nazwa}: ${z.dokument}`)
      .join('. ');
    return {
      tytul: 'Pięć przekrojów, trzy katalogi',
      szeroka: true,
      kolumny: pola.length + 1,
      naglowek: [
        [h('d2 [mm]', {rs: 2}), ...pola.map(([, nazwa]) => h(`${nazwa} [mm]`))],
        pola.map(() => h('T / C / P')),
      ],
      grupy: [
        {
          wiersze: oringi.porownanie.wiersze.map((r) => [
            stale(r.d2),
            ...pola.map(([klucz]) => PRODUCENCI.map((z) => stale(r[klucz][z])).join(' / ')),
          ]),
        },
      ],
      podpis: `W każdej komórce trzy wartości w kolejności: T Trelleborg, C COG, P Parker. Tam, gdzie producent podaje zakres, jest zapis od-do. Wymiary w milimetrach. t dyn. hydr. to uszczelnienie dynamiczne w hydraulice. Źródła. ${zrodla}.`,
    };
  }

  if (wariant === 'szczelina') {
    const s = oringi.szczelina;
    return {
      tytul: 'Największa dopuszczalna szczelina promieniowa S [mm]',
      kolumny: s.zakresyD2.length + 1,
      naglowek: [
        [h('ciśnienie do', {rs: 2}), h('przekrój d2 [mm]', {cs: s.zakresyD2.length})],
        s.zakresyD2.map((z) => h(z)),
      ],
      grupy: ['70', '90'].map((tw) => ({
        nazwa: `Twardość ${tw} Sh A`,
        wiersze: s[tw].map((r) => [`${pl(r.mpa)} MPa`, ...r.s.map((v) => stale(v))]),
      })),
      podpis:
        'Źródło: Trelleborg, tab. 17. Największa dopuszczalna szczelina promieniowa S w milimetrach, dla elementów współosiowych, bez rozszerzania się detalu pod ciśnieniem. Kolumny to zakresy przekroju d2 w milimetrach.',
    };
  }

  if (wariant === 'chropowatosc') {
    const komorka = (v) =>
      v
        ? Object.entries(v)
            .map(([parametr, x]) => `${parametr} ${stale(x, 1)}`)
            .join(', ')
        : '–';
    return {
      tytul: 'Chropowatość powierzchni, wartości najwyższe [µm]',
      zwijana: true,
      kolumny: 4,
      naglowek: [[h('Powierzchnia'), h('Trelleborg'), h('COG'), h('Parker')]],
      grupy: [
        {
          wiersze: oringi.chropowatosc.wiersze.map((r) => [
            r.powierzchnia,
            komorka(r.T),
            komorka(r.C),
            komorka(r.P),
          ]),
        },
      ],
      podpis:
        'Wartości najwyższe dopuszczalne, w mikrometrach. Trelleborg i COG podają Ra i Rz, Parker tylko Ra. Kreska znaczy, że producent tej pozycji nie podaje.',
    };
  }

  if (wariant === 'fazowanie') {
    return {
      tytul: 'Fazowanie wejściowe: najmniejsza długość fazy z',
      kolumny: 3,
      naglowek: [[h('przekrój d2 [mm]'), h('z przy 15° [mm]'), h('z przy 20° [mm]')]],
      grupy: [
        {
          wiersze: fazowaniePrzyjete().map((r) => [
            r.d2Do === null ? 'ponad 7,00' : `do ${stale(r.d2Do)}`,
            stale(r.z15, 1),
            stale(r.z20, 1),
          ]),
        },
      ],
      podpis:
        'Źródło: Trelleborg, tab. 15. Najmniejsza długość fazy z w milimetrach, zależna od kąta fazy (15° albo 20°) i od przekroju O-ringa d2. Przedział przekroju kończy się na podanej wartości.',
    };
  }

  return null;
}

function TabelaOringowBlock({wariant, podpis}) {
  const spec = specTablicyOringow(wariant);
  // Literowka w wariancie ma zatrzymac build, a nie po cichu zgubic tablice.
  if (!spec) throw new Error(`tabelaOringow: nieznany wariant "${wariant}"`);

  const klasy = [styles.tabelaOringow];
  if (spec.szeroka) klasy.push(styles.oringSzeroka);
  if (spec.zwijana) klasy.push(styles.oringZwijana);

  return (
    <figure className={styles.tabelaPierscieni}>
      <div className={styles.tabelaPierscieniWrap}>
        <table className={klasy.join(' ')}>
          <caption className={styles.tabelaPierscieniCaption}>{spec.tytul}</caption>
          <thead>
            {spec.naglowek.map((rzad, i) => (
              <tr key={i}>
                {rzad.map((kol, j) => (
                  <th key={j} scope="col" rowSpan={kol.rs} colSpan={kol.cs}>
                    {kol.t}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          {spec.grupy.map((g, gi) => (
            <tbody key={gi}>
              {g.nazwa ? (
                <tr>
                  <th scope="colgroup" colSpan={spec.kolumny} className={styles.grupaChropowatosci}>
                    {g.nazwa}
                  </th>
                </tr>
              ) : null}
              {g.wiersze.map((w, i) => (
                <tr key={i}>
                  <th scope="row">{w[0]}</th>
                  {w.slice(1).map((kom, j) => (
                    <td key={j}>{kom}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <figcaption className={styles.tabelaPierscieniPodpis}>{podpis || spec.podpis}</figcaption>
    </figure>
  );
}

const BLOCK_COMPONENTS = {
  tekst: TekstBlock,
  obraz: ObrazBlock,
  wideo: WideoBlock,
  rysunek: RysunekBlock,
  galeria: GaleriaBlock,
  plik: PlikBlock,
  osadzenie: OsadzenieBlock,
  tabela: TabelaBlock,
  wzor: WzorBlock,
  tabelaPierscieni: TabelaPierscieniBlock,
  tabelaGwintow: TabelaGwintowBlock,
  tabelaChropowatosci: TabelaChropowatosciBlock,
  tabelaOringow: TabelaOringowBlock,
};

// Renderuje artykuł z CMS-a: tablica bloków (tekst/obraz/galeria/tabela/wzor)
// na widoki zgodne z design systemem strony. Nowe typy bloków dodaje się
// wyłącznie tutaj — BLOCK_COMPONENTS + odpowiadająca kolekcja w config.yml.
export default function BlockRenderer({blocks}) {
  const items = Array.isArray(blocks) ? blocks : [];
  const firstImageIndex = items.findIndex((block) => block?.type === 'obraz');
  const slugger = new GithubSlugger();
  return (
    <SluggerContext.Provider value={slugger}>
      <div className={styles.wrap}>
        {items.map((block, i) => {
          const Component = BLOCK_COMPONENTS[block?.type];
          if (!Component) return null;
          return <Component key={i} {...block} priorytet={i === firstImageIndex} />;
        })}
      </div>
    </SluggerContext.Provider>
  );
}
