# CoreStructuresX per Hytale

Sito pubblico del port di CoreStructuresX. La home raccoglie il replay interattivo di Labyrinth (seed 61, ingresso a quattro porte, 196 moduli ordinari e quattro paratie), i risultati delle simulazioni e lo stato delle verifiche. La guida descrive l’installazione su Hytale Server 0.7.7, la generazione per prossimità, i blocchi connettore, l’editor dei pack e il recupero delle pose con entità e inventari.

Il sito è statico. Per consultarlo in locale esegui `python3 -m http.server 3000` da questa directory. GitHub Pages serve i file dalla radice di `main`.

Esegui `python3 -m unittest discover -s tests -v` per controllare i collegamenti, il replay e la corrispondenza fra i pavimenti 3D e la pianta SVG. Con Python Playwright e Chromium installati puoi eseguire anche `python3 tests/browser_replay.py`. Il test apre un server locale temporaneo e prova i comandi su tre larghezze e la pianta senza JavaScript.

Il replay riproduce le pose registrate dal simulatore in un mondo vuoto. `assets/labyrinth-replay.json` contiene la sequenza, le quote e i connettori. `assets/labyrinth-geometry.json` contiene le superfici dei pavimenti e i bordi bassi dei prefab usati nella simulazione. La pianta SVG conserva la quota di ogni cella percorribile. L’immagine di copertina è un’illustrazione.

Per aggiornare il sito, esegui il benchmark breve dalla repository del plugin con i parametri della guida Labyrinth e conserva la traccia JSONL e il log. Dalla stessa repository esegui `python3 scripts/labyrinth-web.py examples/labyrinth seed61-short.jsonl seed61-short.log ../CoreStructuresX-hytale-website/assets` per rigenerare insieme replay, geometria e pianta.
