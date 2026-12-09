# CoreStructuresX per Hytale

Sito pubblico del port di CoreStructuresX. La home raccoglie il replay interattivo di Labyrinth (seed 0, limite di 64 moduli ordinari), i risultati delle simulazioni e lo stato delle verifiche. La guida descrive l’installazione su Hytale Server 0.7.7, i comandi e il recupero di un’istanza.

Il sito è statico. Per consultarlo in locale esegui `python3 -m http.server 3000` da questa directory. GitHub Pages serve i file dalla radice di `main`.

Il replay ripercorre 66 pose reali in un mondo vuoto. `assets/labyrinth-replay.json` contiene la sequenza, le quote e i connettori. `assets/labyrinth-geometry.json` contiene le superfici dei pavimenti e i bordi bassi dei 28 prefab utilizzati. Le viste 3D e XZ mostrano la stessa posa e le stesse uscite. L’immagine di copertina è un’illustrazione. Per aggiornare un risultato, ripeti il benchmark del plugin e indica la configurazione usata.
