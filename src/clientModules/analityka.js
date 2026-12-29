// Klikniecia o wspolpracy (GA4) i odslony dla piksela OpenAI.
//
// Odslon GA4 przy przejsciach wewnatrz serwisu ten modul NIE wysyla. Robi to
// sam GA4: pomiar zaawansowany ma wlaczone zmiany strony na podstawie historii
// przegladarki. Do 29.12.2026 szly z obu miejsc, wiec kazde przejscie liczylo
// sie podwojnie, a nasza odslona niosla adres odsylajacy z poczatku wizyty
// zamiast poprzedniej podstrony. Wylaczenie tej opcji w panelu GA4 (Strumien
// danych, Pomiar zaawansowany, Wyswietlenia strony) ukryje przejscia.

// Tytul dokumentu podmienia sie dopiero w kolejnej klatce animacji, juz po
// zdarzeniu zmiany trasy (znany problem Docusaurusa, issue #7420). Odslona
// wyslana od razu nosilaby nazwe poprzedniej podstrony. Czekamy wiec na
// klatke, ale z zapadka czasowa: w karcie schowanej w tle przegladarka
// wstrzymuje klatki i samo requestAnimationFrame nigdy by nie zadzialalo.
function poOdrysowaniu(akcja) {
  let wykonane = false;
  const raz = () => {
    if (wykonane) return;
    wykonane = true;
    akcja();
  };
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(raz));
  }
  setTimeout(raz, 300);
}

// Klikniecia, ktore mowia o zainteresowaniu wspolpraca: kazdy link mailto
// (zdarzenie kontakt_mail) i elementy z atrybutem data-zdarzenie. Miejsce na
// stronie idzie z data-miejsce. Jeden nasluch na calym dokumencie, wiec nowe
// przyciski wystarczy oznaczyc atrybutem, bez osobnego kodu.
// Faza capture: wewnetrzny Link zmienia trase w swoim onClick, wiec w fazie
// bubble location.pathname byloby juz adresem docelowym, a nie zrodlowym.
//
// Piksel OpenAI (window.oaiq) istnieje tylko po zgodzie na reklamy. Mail to
// dla kampanii w ChatGPT konwersja, wiec idzie tam jako lead_created; pozostale
// klikniecia zostaja tylko w GA4.
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const el = e.target instanceof Element
      ? e.target.closest('[data-zdarzenie], a[href^="mailto:"]')
      : null;
    if (!el) return;
    if (typeof window.gtag === 'function') {
      window.gtag('event', el.dataset.zdarzenie || 'kontakt_mail', {
        miejsce: el.dataset.miejsce || 'brak',
        page_path: window.location.pathname,
      });
    }
    if (typeof window.oaiq === 'function' && el.matches('a[href^="mailto:"]')) {
      window.oaiq('measure', 'lead_created', {type: 'customer_action'});
    }
  }, true);
}

export function onRouteDidUpdate({location, previousLocation}) {
  // Pierwsze wywolanie po zaladowaniu strony pomijamy: ta odslona poszla juz
  // z loadera piksela. previousLocation jest wtedy puste.
  if (!previousLocation) return;
  if (previousLocation.pathname === location.pathname) return;
  if (typeof window === 'undefined') return;

  poOdrysowaniu(() => {
    if (typeof window.oaiq === 'function') {
      window.oaiq('measure', 'page_viewed', {
        type: 'contents',
        contents: [{id: location.pathname, name: document.title, content_type: 'page'}],
      });
    }
  });
}
