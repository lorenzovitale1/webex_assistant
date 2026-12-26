<div align="center">

<img src="webex_assistant_extension/icons/logo.png" alt="" height="110">

# Polimi Webex Assistant

[English](README.md) · **Italiano**

**Le lezioni registrate, senza tempi morti.**<br>
Salta i silenzi, cambia velocità e scopri a che ora finisci davvero.<br>
Per Webex, Microsoft Stream (SharePoint) e RecMan Polimi.

<a href="https://chromewebstore.google.com/detail/iajeiajiibocdhcdhopeckdalaeeihln"><img src="https://developer.chrome.com/static/docs/webstore/branding/image/YT2Grfi9vEBa2wAPzhWa.png" alt="Disponibile nel Chrome Web Store" height="58"></a>

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/iajeiajiibocdhcdhopeckdalaeeihln?style=flat-square&label=store&color=2e62f0&logo=google-chrome&logoColor=white)](https://chromewebstore.google.com/detail/iajeiajiibocdhcdhopeckdalaeeihln)
[![Ultima release](https://img.shields.io/github/v/release/lorenzovitale1/webex_assistant?style=flat-square&label=release&color=1b47a8)](https://github.com/lorenzovitale1/webex_assistant/releases/latest)
[![Licenza: GPL-3.0](https://img.shields.io/github/license/lorenzovitale1/webex_assistant?style=flat-square&label=licenza&color=34c96a)](LICENSE)

[Funzioni](#funzioni) · [Installazione](#installazione) · [Problemi comuni](#problemi-comuni) · [Privacy](#privacy) · [Per chi sviluppa](#per-chi-sviluppa)

<br>

<img src="docs/screenshots/it/01-panoramica.png" alt="Il popup dell'estensione accanto a un player con la pillola del tempo rimanente" width="880">

</div>

## Funzioni

### Salta le pause, non le parole

Riconosce da sola il rumore dell'aula e la voce del docente: non devi regolare nulla. Ascolta la parte di video già caricata, quindi sa quanto dura ogni pausa: accelera fino a 16× e rallenta **poco prima** che il docente torni a parlare, senza tagliare le parole. Con una connessione lenta si trattiene, per non bloccare il video.

Tre livelli, dietro la freccia del riquadro: **Leggero** (4×), **Bilanciato** (da 4× a 16×, il predefinito) e **Intenso** (da 8× a 16×).

<p align="center"><img src="docs/screenshots/it/02-salta-i-silenzi.png" alt="Il pannello dei silenzi in modalità automatica" width="780"></p>

<details>
<summary><b>Regolare i valori a mano</b></summary>
<br>

Apri la freccia del riquadro "Salta i silenzi" e spegni "Automatico": compaiono gli slider, che partono dai valori in uso.

| Valore | Intervallo | A cosa serve |
| --- | --- | --- |
| Soglia volume | 0% – 60% | Sotto questo livello l'audio è considerato silenzio |
| Ritardo skip | 0 – 3 s | Quanto deve durare il silenzio prima di accelerare |
| Velocità di skip | 2× – 16× | La velocità del video durante i silenzi, se ne è già caricato abbastanza |

</details>

### Sai a che ora finisci davvero

Una pillola nel player mostra quanto manca alla fine, tenendo conto della velocità e delle pause che verranno saltate. Passaci sopra per vedere a che ora finisci e quanto tempo risparmi. È una stima, e diventa più precisa man mano che guardi.

<p align="center"><img src="docs/screenshots/it/03-tempo-nel-player.png" alt="La pillola nel player con ora di fine e tempo risparmiato" width="780"></p>

### Tutto a portata di un tocco

- **Velocità da 0.25× a 10×**, sincronizzata con il menu del player.
- **Login automatico**: inserisce la tua email istituzionale nella pagina di accesso di Webex.
- **Quattro riquadri** per accendere e spegnere le funzioni, con le opzioni dietro la freccia.

<p align="center"><img src="docs/screenshots/it/04-tutto-in-un-tocco.png" alt="Il popup con la velocità e i quattro riquadri delle funzioni" width="780"></p>

### Chiaro o scuro, scegli tu

La modalità scura cambia il popup e le pagine di Webex e RecMan. Puoi attivarla solo su uno dei due siti; video e immagini mantengono i loro colori.

<p align="center"><img src="docs/screenshots/it/05-chiaro-o-scuro.png" alt="Il popup e le pagine di RecMan e Webex, metà in chiaro e metà in scuro" width="780"></p>

## Installazione

1. Apri **[Polimi Webex Assistant sul Chrome Web Store](https://chromewebstore.google.com/detail/iajeiajiibocdhcdhopeckdalaeeihln)**.
2. Clicca su **Aggiungi** e poi su **Aggiungi estensione**.
3. Dall'icona del puzzle in alto a destra, fissa l'estensione per averla sempre a portata di mano.

Funziona su Chrome e sui browser basati su Chromium. Gli aggiornamenti arrivano da soli. L'interfaccia è in italiano o in inglese, secondo la lingua del browser.

<details>
<summary><b>Installazione manuale, senza lo store</b></summary>
<br>

1. Scarica lo zip dall'[ultima release](https://github.com/lorenzovitale1/webex_assistant/releases/latest) ed estrailo in una cartella permanente.
2. Apri `chrome://extensions/` e attiva la **Modalità sviluppatore**.
3. Clicca su **Carica estensione non pacchettizzata** e scegli la cartella che contiene `manifest.json`.

Se hai clonato la repository, la cartella è `webex_assistant_extension`.

</details>

<details>
<summary><b>Safari su Mac</b></summary>
<br>

Non è sull'App Store: si compila da sé, con [Xcode](https://apps.apple.com/app/xcode/id497799835) installato.

1. Clona la repository ed esegui `safari/build.sh`.
2. Sposta `safari/build/Polimi Webex Assistant.app` in Applicazioni e aprila una volta.
3. In Safari apri **Impostazioni > Avanzate** e attiva **Mostra funzionalità per sviluppatori web**. Poi, in **Impostazioni > Sviluppatore**, attiva **Consenti estensioni non firmate**: Safari la disattiva ogni volta che si chiude.
4. In **Impostazioni > Estensioni** attiva Polimi Webex Assistant e consentila sui siti che usi.

In Safari i silenzi vengono saltati solo se il player carica il video a pezzi (Media Source Extensions), perché Safari non lascia ascoltare altro alle estensioni. Con gli altri player il video resta a velocità normale e tutto il resto funziona.

</details>

## Problemi comuni

> [!IMPORTANT]
> **Il salto dei silenzi non parte?** Fai clic in un punto qualsiasi della pagina o del player. I browser permettono di analizzare l'audio solo dopo un'interazione. In Safari dipende anche dal player: vedi [Installazione](#installazione).

Per tutto il resto, [apri una segnalazione](https://github.com/lorenzovitale1/webex_assistant/issues).

## Privacy

Le impostazioni e l'email restano sul tuo dispositivo (`chrome.storage.local`). L'audio è analizzato nel browser, solo quando il salto dei silenzi è attivo: non viene registrato né inviato. Nessun server, nessun tracciamento.

L'estensione si attiva solo su `*.webex.com`, `*.sharepoint.com` e `*.ceda.polimi.it`.

## Per chi sviluppa

<details>
<summary><b>Struttura del progetto</b></summary>
<br>

Manifest V3, JavaScript senza framework né dipendenze.

| File | Contenuto |
| --- | --- |
| [manifest.json](webex_assistant_extension/manifest.json) | Permessi e siti supportati |
| [content.js](webex_assistant_extension/content.js) | Rilevamento del video, audio, velocità, modalità scura e login |
| [silence.js](webex_assistant_extension/silence.js) | Soglia automatica, velocità di skip e stima del tempo |
| [buffer-hook.js](webex_assistant_extension/buffer-hook.js), [lookahead.js](webex_assistant_extension/lookahead.js) | Lettura dell'audio già caricato, per sapere quando finisce una pausa |
| [time-pill.js](webex_assistant_extension/time-pill.js) | Pillola del tempo rimanente nel player |
| [popup.html](webex_assistant_extension/popup.html), [popup.js](webex_assistant_extension/popup.js) | Interfaccia del popup |
| [_locales](webex_assistant_extension/_locales) | Testi in italiano e in inglese |
| [safari/build.sh](safari/build.sh) | Compila l'app per Safari |
| [tests](tests) | Test |

</details>

<details>
<summary><b>Test e nuove versioni</b></summary>
<br>

I test usano solo Node.js:

```
node --test
```

Per pubblicare una versione: **Actions > Release > Run workflow**. Il workflow esegue i test, aggiorna il numero in `manifest.json` e crea la release con lo zip per lo store.

</details>

## Licenza

Copyright © 2026 Lorenzo Vitale. Distribuito con licenza **[GNU GPL v3.0](LICENSE)**, con un **termine aggiuntivo di attribuzione** ai sensi della Sezione 7(b) (vedi [NOTICE](NOTICE)).

Puoi usare, modificare e ridistribuire il codice, anche in altri progetti, a queste condizioni:

- l'opera derivata deve essere rilasciata anch'essa sotto GPL v3.0, con il codice sorgente disponibile;
- devi mantenere l'attribuzione **"Based on Polimi Webex Assistant by Lorenzo Vitale"** con il link a questo repository, nei file sorgente che contengono il codice e nei crediti del tuo progetto (ad esempio nel README);
- devi includere i file `LICENSE` e `NOTICE`.

<sub>Progetto indipendente, non affiliato a Cisco, Microsoft o al Politecnico di Milano.</sub>
