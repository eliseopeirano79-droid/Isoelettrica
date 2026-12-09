# Tutor medico di Isoelettrica

Il pulsante **Tutor medico** apre un pannello accanto al laboratorio. In una finestra stretta su iPad il pannello si sposta sotto il simulatore. Puoi usare **Dati dal simulatore** anche con i pesi assenti. In Eco, sposta la sonda dalla vista apicale quattro camere e osserva cosa cambiano la vista ottenuta, le strutture nel settore e la guida. Nel Tracciato puoi interrogare lo stesso lettore che aggiorna gli intervalli del monitor.

## Installazione nella PWA

1. Apri Isoelettrica via HTTPS o localhost. In **Tutor medico → Modello e funzionamento offline** scegli **Questo dispositivo**.
2. Installa il motore web. Accetta personalmente le condizioni del checkpoint con il tuo account Hugging Face. Scarica i pesi con un token di lettura oppure importa il tuo file da File/Finder. Il token rimane in memoria per la singola operazione. Un modello già importato in AI Edge Gallery si trova nell'archivio privato di quell'app.
3. Il bundle MedGemma richiede 4.692.606.976 byte, più i componenti del runtime e lo spazio di lavoro del browser. Per sostituire i pesi serve temporaneamente spazio per entrambe le versioni. Il download controlla dimensione e SHA-256 alla revisione selezionata. Per un file scelto dallo studente, il pannello mostra il nome e l'impronta del file importato. Il browser può applicare una quota inferiore allo spazio libero del dispositivo.
4. Tocca **Verifica con una generazione**. Per la prova offline, disattiva la rete, riapri la PWA e ripeti. Il pannello segnala la verifica solo se ottiene testo dal runtime del dispositivo mentre il browser segnala assenza di rete. Una prova positiva vale per quel bundle.
5. Le risposte arrivano progressivamente. **Interrompi** termina il worker web e **Libera memoria** scarica il motore. Il tutor si ferma quando la pagina passa in background e libera i pesi dopo 90 secondi di inattività. Su Safari versione, memoria disponibile per processo e supporto WebGPU possono cambiare il risultato. Il browser non offre una misura affidabile della temperatura del chip.

Google documenta circa 4–5 GB per l'inferenza e raccomanda dispositivi con almeno 12 GB di memoria. Il modello E4B è quantizzato a precisione mista 4/8 bit. Il percorso web è in anteprima. La PWA consente di scegliere GPU WebGPU o CPU WebAssembly. Il test CPU ha calcolato un embedding offline con i pesi reali. La prova di generazione MedGemma è distinta. [Guida al modello](https://developers.google.com/edge/litert-lm/models/medgemma-2) · [Confronto dei formati](https://developers.google.com/health-ai-developer-foundations/medgemma/get-started) · [Checkpoint HAI-DEF](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm)

## Server sul Mac

Dalla radice del progetto, con Node 22.13+ e Python 3.11+:

~~~sh
npm ci
npm run ai:assets
uv tool install 'litert-lm==0.20.1'
uv tool install huggingface-hub
hf auth login
litert-lm import --from-huggingface-repo=litert-community/medgemma-2-e4b-it-litert-lm medgemma-2-e4b-it.litertlm medgemma-2-e4b
litert-lm serve --host 127.0.0.1 --port 9379
~~~

Con un bundle già disponibile sul Mac, puoi sostituire il comando di importazione con:

~~~sh
litert-lm import /percorso/medgemma-2-e4b-it.litertlm medgemma-2-e4b
~~~

In un secondo terminale, avvia Isoelettrica:

~~~sh
python3 tools/medgemma/serve.py
~~~

Apri l'indirizzo stampato, normalmente http://127.0.0.1:8770/. Scegli **Server locale LiteRT-LM**, inserisci il codice del processo e usa **Verifica con una generazione**. La PWA interroga il registro del runtime per verificare l'alias. Per controllare i pesi associati si può calcolare anche l'impronta del file con `shasum -a 256`.

Per raggiungere il Mac da iPad serve un indirizzo privato del Mac e un certificato TLS già attendibile sull'iPad con quell'indirizzo tra i Subject Alternative Names. Se l'IP del Mac è 192.168.1.25:

~~~sh
python3 tools/medgemma/serve.py --bind 192.168.1.25 --cert /percorso/mac.pem --key /percorso/mac-key.pem
~~~

Apri sull'iPad l'indirizzo HTTPS stampato e scegli il server dal pannello. Domanda, contesto selezionato e passaggi recuperati arrivano al Mac. La cronologia e i documenti importati restano nell'archivio del browser di origine. Il server accetta una generazione alla volta e inoltra solo al runtime su loopback. Il testo delle richieste è escluso dai log del proxy. Ogni avvio genera un nuovo codice. GitHub Pages e il Mac sono origini web distinte con archivi separati. La scelta del server è esplicita. Tutti i percorsi di generazione previsti sono locali.

Per provare solo la PWA bastano `npm ci`, `npm run ai:assets` e `python3 -m http.server 8770 --bind 127.0.0.1`. Il comando npm prepara risorse verificabili da servire localmente. Su una distribuzione statica senza questi file, l'installazione esplicita scarica le risorse npm della versione indicata nel manifest.

## Biblioteca e fonti

Scegli una delle otto discipline in **Biblioteca medica**. I PDF con testo richiedono l'installazione del lettore locale. Le scansioni richiedono una copia con riconoscimento del testo. TXT e Markdown sono leggibili direttamente. Il materiale viene diviso per pagina fisica del PDF o per titolo della sezione e per passaggio. Il numero di pagina stampato dall'editore può differire dalla pagina fisica.

L'indice testuale è subito disponibile. Per la **ricerca semantica**, installa anche EmbeddingGemma 2 (484.622.336 byte), attiva la casella e importa di nuovo i documenti che vuoi indicizzare. La PWA calcola localmente vettori normalizzati e conserva testo, posizione, impronta del documento e impronta dei pesi in IndexedDB. Combina la somiglianza coseno con la corrispondenza delle parole per recuperare fino a tre passaggi. L'indice vettoriale usa una scansione locale dei passaggi, adatta a biblioteche personali. [Guida a EmbeddingGemma 2](https://huggingface.co/litert-community/embeddinggemma-2-740m-litert-lm)

In **Consultazione scientifica** ogni affermazione richiede un riferimento al passaggio e una citazione letterale verificata prima della visualizzazione. Tocca il riferimento per rileggere il testo. Reimportare lo stesso nome nella stessa disciplina sostituisce la versione quando l'indicizzazione è completa. Se la versione viene rimossa, una vecchia risposta lo segnala. I riferimenti attestano che il brano esiste. L'aderenza dell'interpretazione e gli eventuali conflitti tra fonti richiedono giudizio scientifico. I documenti sono dati in un messaggio delimitato. Gli unici controlli interattivi accessibili sono quelli registrati dall'app e richiedono conferma. La biblioteca parte vuota. Importa solo materiali per cui hai titolo all'uso.

## Componenti e contratti

Lo [schema JSON v1](../../medical-ai/context-v1.schema.json) descrive i dati letti dal simulatore. Per i valori ECG inseriti tramite segnaposto il software scrive direttamente numero e unità dal lettore deterministico. Le inferenze del modello rimangono nel testo della risposta.

| File | Responsabilità |
| --- | --- |
| `medical-ai/context.mjs` | Schema v1, strumento di lettura con argomenti ammessi, provenienza, controlli fra misure e ambito del paziente. Contesto limitato alla domanda e alla sezione corrente. |
| `medical-ai/ecg-measures.js` | Lettore deterministico di RR, PR, QRS, QT e QTc, condiviso con monitor e dataset. Distingue eventi sintetici e tracce campionate. |
| `medical-ai/tutor.mjs` | Motore unico, istruzioni permanenti in italiano, dieci modalità, messaggi, cronologia locale e citazioni verificate. |
| `medical-ai/actions.mjs` | Proposte con identificatori ammessi, controllo dello stato, applicazione dopo conferma e annullamento. |
| `medical-ai/runtime.mjs`, `runtime-worker.js` | Contratto `generate(messages,{signal,tokens,onText})`, streaming, interruzione, rilascio del modello e selezione del luogo di esecuzione. |
| `medical-ai/storage.mjs`, `assets.json` | Persistenza, digest, transazioni, controllo della quota e sostituzione. L'importazione da file può usare IndexedDB sui browser senza scrittura OPFS. |
| `medical-ai/knowledge.mjs` | Importazione, segmentazione, ricerca locale, versionamento e verifica delle citazioni. |
| `medical-ai/panel.mjs`, `panel.css` | Pannello contestuale, controlli da tastiera e puntatore, modalità, stato, apertura delle fonti e azioni. |
| `tools/medgemma/` | Server, generazione dei dati, revisione, SFT, verifica dei pesi, esportazione e valutazione comparativa. |

L’SDK web è `@litert-lm/core@0.20.1`. Il percorso Swift ufficiale usa `LiteRTLM.Engine` con Metal e messaggi in streaming. Il repository distribuisce una PWA e non contiene un target Xcode. Un contenitore WKWebView dovrebbe importare i pesi nel proprio Application Support e implementare lo stesso contratto con un canale limitato alla WebView locale, annullamento e rilascio su pressione di memoria o stato termico critico. Questa opzione resta da costruire e verificare su hardware Apple se la PWA non supera la prova sul dispositivo. [API Swift e JavaScript](https://developers.google.com/edge/litert-lm/models/medgemma-2)

## Specializzazione dei pesi

Il dataset v1 è in `dataset/candidati-v1.jsonl.gz`. Comprende 943 esempi sintetici. Le 394 spiegazioni aperte e schede anatomiche richiedono revisione. Dei 549 esempi con risposta deterministica, 420 vanno al train, 48 alla validation e 81 al test. Il pilota misura soprattutto calcolo, lettura di strumenti e gestione di dati mancanti. Per specializzare la didattica e il ragionamento cardiologico occorre revisionare e ampliare gli esempi clinici prima dell'addestramento.

~~~sh
mkdir -p tools/medgemma/runs
D=tools/medgemma
node "$D/dataset.cjs" > "$D/runs/candidati.jsonl"
python3 "$D/prepare.py" "$D/runs/candidati.jsonl" "$D/runs/split"
~~~

Per ogni esempio clinico il revisore controlla fisiologia, consegna, risposta, fonte, diritti d'uso e grado di certezza. Registra una riga JSON per decisione, con `id`, `digest` copiato dall'esempio, `reviewer` nominativo e `decision` uguale ad `approved` oppure `rejected`. Può aggiungere note. Riesegui `prepare.py` con una **nuova cartella** e `--reviews revisioni.jsonl`. Il digest impedisce di trasferire la revisione a testo modificato. Famiglia, paziente virtuale e coppie identiche di domanda/risposta restano nello stesso split. Il manifest pubblica digest e famiglie. Si rigenerano gli split prima di iniziare una nuova serie di confronti.

Usa un ambiente Python 3.11+ isolato su una macchina con GPU CUDA compatibile BF16, memoria di sistema e spazio sufficienti per checkpoint completo, adapter, merge BF16 e conversione. L'ambiente deve consentire un kernel Jupyter e l'installazione delle dipendenze del tutorial. Occorre accesso autorizzato anche al [checkpoint di training](https://huggingface.co/google/medgemma-2-E4B-it). Esegui `hf auth login` sulla macchina che lavorerà sui pesi.

~~~sh
D=tools/medgemma
python3 "$D/recipe.py" "$D/runs/split" "$D/runs/esperimento-01" --steps 40
jupyter nbconvert --to notebook --execute --ExecutePreprocessor.timeout=-1 \
  --output eseguito.ipynb "$D/runs/esperimento-01/specializzazione.ipynb"
~~~

La ricetta scarica il notebook Google a commit fissato e ne controlla lo SHA-256. Parte dal checkpoint BF16 fissato alla revisione `394ee9f08c07a240872abc64a7b63e0bb8cbc13b`. Misura il modello di base su validation, esegue Supervised Fine-Tuning (SFT) con adapter LoRA sui moduli linguistici e verifica che sia cambiato il digest dei tensori addestrabili. `--qlora` attiva l'opzione di addestramento a 4 bit del tutorial. Valuta l'adapter, esegue il merge e la quantizzazione post-addestramento, esporta `litert/model.litertlm` e registra la ricetta di quantizzazione effettiva. Il target preferenziale è misto 4/8 bit. `bundle.json` riporta la ricetta disponibile e l'impronta del risultato. Il file esportato è importabile nel pannello.

Conserva `pip-freeze.txt`, manifest, digest prima/dopo, adapter, pesi esportati e versione CUDA/driver insieme alle metriche. Per ripetere una configurazione già eseguita passa `--constraints /percorso/pip-freeze.txt` alla ricetta. Alcune dipendenze ufficiali di conversione sono nightly. Alla prima esecuzione occorre verificarne il funzionamento nell'ambiente scelto. L'opzione `--upstream file.ipynb` accetta una copia locale con l'impronta attesa. [Ricetta Google fissata](https://github.com/google-health/medgemma/blob/311b0458271d1b632995b1167ac7475741ed8415/notebooks/fine_tune_text_and_convert_to_litert_lm.ipynb)

Per il confronto finale importa il modello esportato nel runtime locale con un alias distinto. Avvia `litert-lm serve` e confronta i due bundle sul medesimo test congelato:

~~~sh
D=tools/medgemma
litert-lm import "$D/runs/esperimento-01/litert/model.litertlm" isoelettrica-cardio-01
python3 "$D/evaluate.py" "$D/runs/split" "$D/runs/base-test.json" --model medgemma-2-e4b
python3 "$D/evaluate.py" "$D/runs/split" "$D/runs/cardio-test.json" --model isoelettrica-cardio-01
python3 "$D/compare.py" "$D/runs/base-test.json" "$D/runs/cardio-test.json" "$D/runs/confronto.json"
~~~

L'output separa risultati per compito, regressioni ed esempi da valutare manualmente. Il revisore confronta le spiegazioni in cieco rispetto al modello su correttezza, distinzione tra dato e inferenza, collegamenti causali, pertinenza e fondamento delle fonti. Una misura globale sugli intervalli ECG non valida la didattica clinica. I tutorial ufficiali includono fine-tuning multimodale. Per attivarlo in Isoelettrica servono coppie immagine/reperto autorizzate con split per soggetto, revisione specialistica e test separati per tracciati, immagini ferme e cine-loop. Il pilota usa solo testo e dati strutturati. La distillazione richiederebbe un docente validato e licenza compatibile per i target generati. [Tutorial ufficiali](https://github.com/google-health/medgemma/tree/main/notebooks)

## Verifiche

`npm test` copre anche il tutor e i controlli locali del dataset e del proxy. Con Playwright Python e ReportLab installati, dopo `npm run ai:assets`, puoi eseguire:

~~~sh
python3 tools/medgemma/browser_check.py chromium
python3 tools/medgemma/browser_check.py webkit
python3 tools/medgemma/browser_check.py chromium --backend cpu --embedding /percorso/embeddinggemma-2-740m.litertlm
~~~

Le prime due prove esercitano la PWA, la sonda, il PDF e la riapertura con server spento. La terza carica i pesi effettivi, verifica un vettore normalizzato e indicizza/recupera un documento a rete spenta. Con `--chat /percorso/medgemma-2-e4b-it.litertlm` la prova esegue anche una generazione e un turno attraverso il pannello. Per un eseguibile Chromium specifico imposta `ISO_CHROMIUM`. I test ordinari non scaricano modelli.

## Licenze

L'app distribuisce il codice del tutor, gli esempi sintetici e il bundle JavaScript. I pesi si ottengono dai rispettivi distributori. Il runtime LiteRT-LM, PDF.js e il checkpoint pubblico di EmbeddingGemma 2 usato qui dichiarano Apache-2.0. Le attribuzioni del codice incluso sono in `medical-ai/THIRD-PARTY.txt`. Per ridistribuire pesi MedGemma, anche personalizzati, si applicano i termini HAI-DEF, le restrizioni d'uso, gli obblighi di attribuzione, avviso e indicazione delle modifiche. I materiali importati mantengono le proprie condizioni. L'uso previsto è didattico su dati del simulatore. [HAI-DEF Terms of Use](https://developers.google.com/health-ai-developer-foundations/terms) · [MedGemma](https://developers.google.com/health-ai-developer-foundations/medgemma/)
