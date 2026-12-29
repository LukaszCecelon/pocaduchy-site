import React from 'react';
import Link from '@docusaurus/Link';
import tresc from '@site/content/pasek-wspolpracy.json';
import {zUkosnikiem} from '@site/src/lib/powiazania';
import styles from './PasekWspolpracy.module.css';

// Dyskretna informacja pod tablicami Wiedzy i kalkulatorami, ze autor bierze
// zlecenia projektowe. Teksty w content/pasek-wspolpracy.json; puste pola =
// paska nie ma, wiec strona wyglada jak dotad.
//
// Wpisy i odcinki maja pasek tylko z listy "strony" w tym samym pliku: temat
// ma byc bliski zleceniom, zeby nie wisial pod kazdym tekstem.
export function maPasek(adres) {
  return (tresc.strony || []).includes(zUkosnikiem(adres || ''));
}

// Krotka wersja na gorze strony, w wierszu z data i autorem. Nie zajmuje
// miejsca nad trescia, wiec tablica albo film zostaja tam, gdzie byly. Osobna
// nazwa zdarzenia: wspolpraca_pasek ma w GA4 wlasna historie i dalej znaczy
// klikniecie paska pod trescia.
export function LinkWspolpracy({miejsce, className}) {
  if (!tresc.link) return null;
  return (
    <Link
      to="/uslugi/"
      data-zdarzenie="wspolpraca_gora"
      data-miejsce={miejsce}
      className={className}>
      {tresc.link}
    </Link>
  );
}

export default function PasekWspolpracy({miejsce}) {
  if (!tresc.tekst || !tresc.link) return null;
  return (
    <aside className={styles.pasek}>
      <p className={styles.tekst}>{tresc.tekst}</p>
      <Link
        to="/uslugi/"
        data-zdarzenie="wspolpraca_pasek"
        data-miejsce={miejsce}
        className={styles.link}>
        {tresc.link}
      </Link>
    </aside>
  );
}
