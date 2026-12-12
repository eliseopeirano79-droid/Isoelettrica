# STATO — registro di avanzamento

Aggiorna questa pagina alla fine di ogni sessione. Stati ammessi: `da fare` · `in corso` (con criteri aperti) · `completato` · `bloccato` (con motivo).

| # | Prompt | Stato | Ultima sessione | Criteri aperti / note |
|---|--------|-------|-----------------|-----------------------|
| 01 | Fondazioni: orologio, regioni, attivazione sinusale | in corso | 2026-09-23 · v44 | CardiacClock in sola lettura; 17 segmenti VS; grafo illustrativo condiviso e registrato sul cuore, rientri e Kent selezionabile. Mancano attivazione regionale validata, regioni atriali/VD/setto, LAT/APD/isocrone e validazione sinusale a 70 bpm. |
| 02 | Ciclo cardiaco in 7 fasi, pannello Wiggers, parametri | da fare | — | — |
| 03 | Valvole: anatomia e animazione passiva | in corso | 2026-09-23 · v44 | Cuspidi semilunari ricostruite, inserzioni e coaptazione condivise. Mancano gradienti di pressione, anatomia completa e validazione. |
| 04 | Nomenclatura totale | da fare | — | — |
| 05 | Cardiopatie congenite | in corso | 2026-09-23 · v44 | Sette morfologie illustrative modificabili oltre al Botallo. Mancano cardiopatie complesse, shunt e conseguenze emodinamiche. |
| 06 | Cardiopatie acquisite e dispositivi | da fare | — | — |
| 07 | Aritmie: attivazione e movimento | da fare | — | — |
| 08 | Flusso sanguigno e resa grafica | da fare | — | — |
| 09 | Circolazione fetale e transizione neonatale | da fare | — | — |
| 10 | Revisione clinica e tecnica (ricorrente) | in corso | 2026-09-23 | Revisione tecnica e limiti documentati. Nessuna certificazione indipendente di un cardiologo; verifica iPad non eseguita. |

## Visita interattiva ed Eco · 12 dicembre 2026

**48.1.1 · in corso** sul ramo `feat/visita-interattiva-48`. Dalla 48.0.0 sono stati aggiunti i segnali sintetici posteriori e destri dal dipolo, la revisione del battito al tempo dell’audio, il fonendoscopio sul torace 3D, i controlli di settore e contatto e la verifica dei reperi in ombra. L’adattatore copre 31 visite e 61 stati raggiungibili. Il prototipo della sonda a distanza è stato provato in due finestre locali con orientamenti simulati.

270 test Node e 5 Python superati senza esclusioni. Verificati 15 percorsi di acquisizione Eco, aggiornamenti dalla 48.0.0 e dalla 48.1.0 con correzione offline, tocco in WebKit e penna emulata in Chromium. I test su dispositivi Apple fisici, la connessione WebRTC fra iPhone e iPad, il controllo dei tempi audio su hardware e la revisione clinica indipendente restano aperti. Avvio, cadenza e memoria non raggiungono stabilmente tutti gli obiettivi.

[Avvio, prove e limiti della 48.1.1](reports/2026-12-12-visita-481.md) · [Stesso battito](reports/visita-481/29-sincrono.webp) · [Filmato](reports/visita-481/persone.mp4) · [Matrice delle sezioni](reports/visita-481/sezioni.webp)

## Visita interattiva · 12 dicembre 2026

**48.0.0 · in corso** sul ramo `feat/visita-interattiva-48`, dalla 47.9.2. In Casi clinici si può aprire la visita preoperatoria, montare dieci elettrodi, registrare e misurare i fogli A/B, correggere sul paziente e rivedere lo stesso segmento. La provenienza del foglio del collega è distinta. Restano accessibili i casi guidati e i progressi precedenti.

Il catalogo libero comprende 31 ingressi e 42 stati raggiungibili. Le prime otto stazioni hanno percorsi dedicati. Sono presenti esame manuale sul braccio, confronto simultaneo di monitor, toni e polso, Eco al letto, archivio delle clip, Simpson modificabile e debrief. La console riprende le correzioni Eco 47.9.3. Il tutor locale è facoltativo.

Verifica software con ChromeDriver attivo, 257 test Node e 5 Python superati. Eseguiti percorsi Chromium e WebKit, controllo della cache offline e matrice da 180 fotogrammi. La scena 3D con ombre resta lenta nel rendering software. Restano aperti iPad e Pencil fisici, validazione clinica indipendente, rifinitura del comportamento e della sonda, segnali posteriori e copertura delle varianti. Esperimento a due dispositivi rinviato.

[Avvio, prove, schermate e limiti](reports/2026-12-12-visita-48.md) · [Fonti](reports/visita-48/fonti.md) · [Matrice Eco](reports/visita-48/sezioni.webp)

## Laboratorio Eco · 30 novembre 2026

47.9.2 usa un volume anatomico condiviso per pareti e sangue nel B-mode e nel Color. Il controllo dei materiali copre tagli centrali e obliqui nelle 15 finestre. [Verifica e limiti](reports/2026-11-30-eco-47-9-2.md)

47.9 in revisione sulla PR 18, derivata dalla 47.8. La modalità guidata registra i movimenti della sonda, il Color proietta la velocità sul raggio locale e il riempimento delle pareti usa i lumi geometrici disponibili. Campionamento di 607 configurazioni e 6.677 confronti con il taglio integrale. Restano aperti revisione clinica, apparato sottovalvolare completo, flusso dei rami polmonari e verifica su iOS fisico. [Rapporto, immagini e pose riproducibili](reports/2026-11-30-eco-47-9.md)

## Laboratorio Eco · 26 novembre 2026

La 47.8 aggiunge taglio in fase, superfici valvolari condivise, cinque finestre, studio biplano anatomico, archivio delle acquisizioni con selettore 2D/3D, PW, TDI anulare e Simpson biplano. La validazione clinica e su dispositivo fisico resta aperta. [Verifiche e limiti](reports/2026-11-26-eco-47-8.md)

## Hash di riferimento del motore ECG

Alla prima sessione registra qui il percorso e l'hash (sha256) di ogni file del motore ECG e di ogni file dell'app pubblicata che il prototipo condivide. Ogni sessione successiva li ricontrolla e riporta l'esito nel report.

| File | sha256 |
|------|--------|
| engine.js | f578675e70fd9f4d7f4e0e48c34fc6979b1010d461626ff6104f94d85b931dcd |
| data.js | 95d6242ea3fff572c494d751462a1afda5e11774a55e899bbaa87717561ae577 |
| ipertrofie.js | aa1f1377c6304fd009e21bdfa728dbf685a7dda0343b6fc9c7f3cd9a4a88a39d |
| quiz.js | 24bafdf1d0108b6926cc6c28d36a9c3ad47fca923e25fb5e0d70e70e623a4c54 |
| atlante-digitale.js | 1f86e2147fbc5a805416f0cb164e72b39b01f2135419f80e037f9f5072aa02ea |
| ptbxl.js | 246c9ca8b5ee57c0d74e5bedc4819cdcba0e48c2075b05b6d37fed85a0ab4b02 |
| prototipo-cuore/heart-z-anatomy.glb | 66c3c5d1de97663d8b82a10d57968c2bc2a938fba05d5b11911d402290c5c1af |

## Registro delle sessioni

Una riga per sessione, la più recente in alto.

| Data | Prompt (e parte) | Ramo | Commit finale | Esito |
|------|------------------|------|---------------|-------|
| 2026-12-12 | Dal contatto al battito · 48.1.1 | feat/visita-interattiva-48 | [Rapporto e collaudo](reports/2026-12-12-visita-481.md) | In corso. Posteriori, auscultazione, sincronismo, Eco e aggiornamento offline verificati per scenari. Restano aperti prestazioni, dispositivi reali, WebRTC e revisione clinica. |
| 2026-12-12 | Il paziente al centro della simulazione · 48.0.0 | feat/visita-interattiva-48 | [Rapporto e sequenza visiva](reports/2026-12-12-visita-48.md) | In corso. Montaggio e registrazioni, otto percorsi, esame, Eco e revisione verificati per scenari. Restano aperti dispositivi fisici, prestazioni 3D e revisione medica indipendente. |
| 2026-11-21 | Eco e ambulatorio valvolare · v47.7 | release/eco-47-7 | [Report del rilascio](reports/2026-11-21-eco-v47-7.md) | Aggiornamento sul percorso della PWA esistente. Verifiche dei modelli e della cache completate. Prova su iPhone fisico e revisione clinica indipendente aperte. |
| 2026-11-18 | Casi, guide e laboratorio Eco · v47.0 | v47 (da main e35f7ea) | commit con il report v47 | 12 casi guidati nuovi (27 in tutto, 116 decisioni con fonte), 7 guide, scheda Eco con 9 proiezioni, valvole animate, 5 quadri e localizzatore 3D; 198 test Node + 5 Python; torace Z-Anatomy reale nel localizzatore; coerenza ecografica verificata con misure (scala, setto, finestre fra le coste, ombre costali); comandi dell'ecografo (profondità, guadagno, calibro, M-mode) e collegamenti a esami reali; engine.js e data.js invariati; revisione clinica, prova su iPad reale e pubblicazione da fare |
| 2026-11-12 | Kit v46.1 e revisione visiva dei pazienti · v46.2 | feat/pazienti-v46-2 → main | commit con questo report | Richiesta esplicita di caricamento e miglioria; coperta drappeggiata adattata alla posa, capelli volumetrici, abiti separati, quattro proporzioni distinte, zoom touch; Turno di guardia e approfondimenti; 176 test Node + 5 Python; 9 hash protetti invariati; rendering offline verificati; WebGL/Safari su iPad reale restano da verificare |
| 2026-11-12 | Rilascio ufficiale v46.0 autorizzato | feat/casi-clinici-v46 → main | PR di rilascio v46 | Consenso esplicito alla pubblicazione; revisione applicativa 931e439; 169 test Node + 5 Python superati in preparazione; 9 file protetti invariati; distribuzione tramite GitHub Pages con controllo della versione pubblica; revisione clinica e prova su iPad reale aperte |
| 2026-11-11 | Integrazione kit v46 e correzioni dei casi | feat/casi-clinici-v46 | commit che contiene il report | Preparata in locale; 20/20 impronte del kit verificate prima delle correzioni; 169 test Node + 5 Python; 66 decisioni percorse tramite DOM; download reale PTB-XL n. 23 verificato con Node/jsdom; 9 file protetti invariati; prova visiva e iPad aperte; nessuna pubblicazione |
| 2026-11-11 | Casi clinici con paziente 3D · v46.0 | feat/casi-clinici-v46 | da caricare | 15 casi guidati (66 decisioni con fonte), 96 ECG reali da PTB-XL, corpo umano MakeHuman CC0; 163 test Node + 5 Python; prova in Chrome simulato a misura iPad e telefono; motore ECG e dati invariati (hash verificati); revisione di un cardiologo e prova su iPad da fare |
| 2026-10-21 | Hotfix avviso aggiornamenti ricorrente · v45.1 | fix/update-popup-v45-1 | PR hotfix | Versioni worker/pagina confrontate, rinvio per release, 149 test Node + 5 Python superati; prova Safari da fare; motore ECG invariato |
| 2026-09-23 | Interfaccia adattiva, tema e schermo intero · v45 | feat/interfaccia-adattiva-v45 | commit che contiene il report | 145 test Node + 5 Python; menu ricercabili; verifica visiva desktop, tablet e telefono nel browser; nessuna modifica clinica |
| 2026-09-23 | Rilascio ufficiale v44.0 autorizzato | feat/conduzione-patologia-v44 → main · PR #7 | commit che contiene il report di rilascio | Autorizzazione esplicita alla pubblicazione; revisione applicativa 992bf4e; 140 test Node + 5 Python; distribuzione tramite GitHub Pages |
| 2026-09-23 | Osti venosi/cavali, infundibolo e tronco polmonare · v44 | feat/conduzione-patologia-v44 | commit che contiene questo report | 140 test Node + 5 Python; raccordi interno/esterno e biforcazione continua; anteprima desktop verificata; non pubblicata |
| 2026-09-23 | Raccordi vascolari, semilunari, congenite e Fisiologia · v44 | feat/conduzione-patologia-v44 | commit che contiene questo report | 135 test Node + 5 Python; anteprima desktop/mobile; riferimento di Fisiologia invariato; non pubblicata |
| 2026-09-23 | Meccanica coerente richiesta dall’utente · v44 | feat/conduzione-patologia-v44 | commit che contiene questo report | 125 test Node + 5 Python; elasticità e vincoli geometrici; anteprima verificata; non pubblicata |
| 2026-09-23 | Correzioni richieste dall’utente · v44 | feat/conduzione-patologia-v44 | commit che contiene questo report | 114 test Node + 5 Python; anteprima verificata; pubblicazione da autorizzare |
| 2026-09-23 | Integrazione app + 01 A | feat/anatomia-app | 99302d7 | v43 pubblicata con consenso esplicito tramite PR #6; Pages e aggiornamento cache verificati; prompt 01 aperto |

## Cosa è completo e cosa manca

Copia sincronizzata con la scheda "Cosa è completo e cosa manca" del prototipo. Aggiornala a ogni sessione.

- Completo: nuova Anatomia con laboratorio adulto e fetale separato; vecchi assi e orbitali preservati in Fisiologia; cuore Z-Anatomy sotto ECG e in Coronarie; raccordo polmonare aggiunto; grafica comune; controlli preesistenti delle occlusioni e territori; funzionamento offline degli asset; CardiacClock in sola lettura. Il laboratorio precedente conserva sezioni, valvole animate, parametri, Botallo, ostruzioni, mappe tissutali e importazione/esportazione.
- Aggiunto in v44: conduzione e impulsi nello stesso spazio del modello, vie rapida/lenta, Kent in 10 sedi e James opzionale; rientri AVNRT/AVRT illustrativi; BAV III e blocchi di branca con animazione dedicata; Patologia con 172 voci (101 ECG, 8 valvole animate, Botallo configurabile, 7 morfologie congenite illustrative, 55 localizzazioni); trasparenza e coronarie nascoste; tema chiaro; correzione del restringimento polmonare. Queste aggiunte non completano i moduli avanzati del kit.
- Aggiunta nella revisione meccanica v44: risposta massa–molla–smorzatore a passo temporale fisso, deformazione continua comune e normali aggiornate; attacchi valvolari e corde vincolati, riferimenti e selezione sulla superficie deformata, rigidità/smorzamento relativi modificabili. È un modello elastico ridotto, non una simulazione completa di pressioni o tessuti.
- Aggiunta nella revisione anatomica v44: arco raccordato e tre tronchi epiaortici; quattro osti venosi condivisi con la parete atriale; polmonari prossimali e Botallo collegati sulle superfici; cuspidi semilunari a tasca; vie internodali anteriore/Wenckebach/Thorel e Bachmann. Il livello anatomico di Fisiologia usa lo stesso atlante, con riferimento preesistente invariato.
- Mancante o non ancora modellato: attivazione regionale validata e isocrone, grafo elettrofisiologico validato, dizionario TA completo, HemoModel, valvole passive guidate da gradienti, simulazioni complete di cardiopatie congenite/acquisite, mezzo eccitabile per rientri/FV, streaming e saturazioni fetali cliniche, suoni, prestazioni iPad. I controlli meccanici del laboratorio precedente possono ancora impostare la frequenza sinusale: separazione da completare nel prompt 01 prima di avanzare al 02.

## Priorità confermate dall’utente il 23 settembre

La richiesta attuale supera il vincolo originario «solo prototipo»: integrare nell’app preservando la grafica approvata, chiamare **Fisiologia** il laboratorio preesistente degli assi e **Anatomia** quello nuovo. Nessun’altra sezione viene eliminata o rinominata. v43 pubblicata e verificata. Pubblicazione ufficiale v44.0 autorizzata esplicitamente dall’utente, tramite PR #7 e GitHub Pages. Registro di rilascio: `reports/2026-09-23-rilascio-v44.md`.

Tutti i prompt originali restano in `sviluppo/prompts/`; non si considerano completati dalla presenza delle animazioni illustrative precedenti. La parte 01 A non soddisfa ancora l’intera accettazione del prompt 01. I prompt 03 e 05 sono avviati soltanto nelle parti richieste; gli altri moduli restano aperti secondo la tabella.

La richiesta successiva sulle vie accessorie, Patologia, trasparenza e tema è stata affrontata come correzione esplicitamente richiesta, senza dichiarare completati i prompt 02–09. Dettagli, fonti e limiti nel report `reports/2026-09-23-conduzione-patologia-v44.md`.

L’ulteriore richiesta di fisica è trattata nella stessa proposta v44, con vincoli geometrici e dinamica elastica semplificata. Non completa i prompt 02–03 né introduce pressioni calibrate, interazione fluido–struttura o collisioni complete. Dettagli nel report `reports/2026-09-23-meccanica-coerente-v44.md`.

La revisione di osti, Botallo, arco e semilunari è documentata in `reports/2026-09-23-raccordi-anatomici-v44.md`. Anteprima aggiornata senza cache: `http://127.0.0.1:8002/?preview=1`.

La revisione v45 riguarda soltanto l’interfaccia: Teoria adattiva, sfondo coerente in fullscreen, cuore a schermo intero, controlli condivisi e menu desktop ricercabili. Non completa i prompt clinici del kit. Dettagli in `reports/2026-09-23-interfaccia-adattiva-v45.md`.
