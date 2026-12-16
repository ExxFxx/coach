/* Inhalte des Artikulationscoachs. Alles lokal, keine Netzwerkzugriffe. */
(function () {
  "use strict";

  /* ---------- Zeiten in Sekunden (hier lassen sich die Dauern anpassen) ---------- */
  const CFG = {
    atem: 20,          // Bauchatmung: 2 Zyklen (4 s ein, 6 s aus)
    lockerung: 20,     // Kiefer, Lippen, Zunge
    zungenbrecher: 30, // je Zungenbrecher (2 Stück = 60 s, je 3 Stufen à 10 s)
    stimme: 20,        // ein Satz in einer Variante (wechselt täglich)
    aehmRec: 60,       // Ähm-Training und Start-/Vergleichsaufnahme: Sprechzeit
    denkzeit: 5,       // Spontantraining: Denkzeit
    wort: 60,          // Wortschatz-Training
    extend: 15,        // "+15 s"-Knopf
    backupTage: 14,    // Backup-Erinnerung
    aufnahmeTage: 7,   // Übungsaufnahmen werden danach gelöscht
    vergleichTage: 28  // Abstand der Vergleichsaufnahmen
  };

  /* Festes Thema für Start- und Vergleichsaufnahme (immer dasselbe) */
  const BASIS_THEMA = "Beschreibe, wie ein ganz normaler Schultag bei dir abläuft, vom Ankommen bis zum Heimgehen.";

  /* ---------- Zungenbrecher (34) ---------- */
  const ZUNGENBRECHER = [
    "Fischers Fritz fischt frische Fische, frische Fische fischt Fischers Fritz.",
    "Blaukraut bleibt Blaukraut und Brautkleid bleibt Brautkleid.",
    "Zwischen zwei Zwetschgenzweigen zwitschern zwei Schwalben.",
    "Der Cottbuser Postkutscher putzt den Cottbuser Postkutschkasten.",
    "Es klapperten die Klapperschlangen, bis ihre Klappern schlapper klangen.",
    "Hinter Hermann Hannes Haus hängen hundert Hemden raus.",
    "Wir Wiener Waschweiber würden weiße Wäsche waschen, wenn wir wüssten, wo warmes Wasser wäre.",
    "Zehn zahme Ziegen zogen zehn Zentner Zucker zum Zoo.",
    "Acht alte Ameisen aßen am Abend Ananas.",
    "Schneiders Schere schneidet scharf, scharf schneidet Schneiders Schere.",
    "Wenn Fliegen hinter Fliegen fliegen, fliegen Fliegen Fliegen nach.",
    "Der Bäcker backt Brezeln, Brötchen und Brot.",
    "Zwei zischelnde Schlangen zischen zwischen zwei Zweigen.",
    "Bürsten mit schwarzen Borsten bürsten besser als Bürsten mit weißen Borsten.",
    "In Ulm, um Ulm und um Ulm herum.",
    "Die Katze tritt die Treppe krumm.",
    "Zweiundzwanzig zahme Zebras zogen zweimal zwei Zentner zum Zirkus.",
    "Sieben Schneeschieber schieben sieben Schippen Schnee.",
    "Sechsundsechzig Sägen sägen sechsundsechzig Zypressen.",
    "Schnecken erschrecken, wenn Schnecken an Schnecken schlecken, weil zum Schrecken vieler Schnecken Schnecken nicht schmecken.",
    "Zwanzig Zwerge zeigen Handstand: zehn im Wandschrank, zehn am Sandstrand.",
    "Der dicke Dachdecker deckt dir dein Dach dicht.",
    "Kleine Kinder können keine kalten Kirschkerne knacken.",
    "Lange Lieder lernt Lena leichter als lange Listen.",
    "Müllers Mühle mahlt mehr Mehl als Maiers Mühle.",
    "Rote Rosen rascheln rau im rauen Regen.",
    "Der Kapitän kauft keine kalte Kartoffelsuppe.",
    "Mit Mut und Muße malt Max mehr Muster mit Mustermalstiften.",
    "Pappkartons packen Paula und Paul, pausenlos, pünktlich und prima.",
    "Streng streicht der Strickstrumpf-Stricker seine Strickstrümpfe.",
    "Bleib bei deiner Brotbüchse, bis das Brot bröckelt, Bruder.",
    "Die Schulleiterin schreibt schnell Schulbriefe, die schön schlicht schließen.",
    "Frische Fragen frisch gefragt fordern fast freche Antworten.",
    "Kluge Kinder klatschen klar und kräftig, kurz und klangvoll."
  ];

  /* ---------- Sätze für Atmung & Stimme (14) ---------- */
  const STIMMSAETZE = [
    "Das können wir gern morgen in Ruhe besprechen.",
    "Ich habe mir das genau angesehen und finde den Vorschlag gut.",
    "Vielen Dank, dass Sie sich die Zeit genommen haben.",
    "Heute haben wir viel geschafft und das ist ein gutes Zeichen.",
    "Ich möchte Ihnen kurz erklären, wie wir vorgehen.",
    "Jedes Kind lernt in seinem eigenen Tempo.",
    "Wir finden gemeinsam eine gute Lösung für Ihr Kind.",
    "Das war ein wirklich wichtiger Schritt für die Klasse.",
    "Bitte sagen Sie mir, was Ihnen dabei wichtig ist.",
    "Ich nehme Ihre Sorge ernst und schaue mir das genau an.",
    "Morgen früh beginnen wir mit einer kurzen Lesezeit.",
    "Kleine Fortschritte sind der Anfang großer Veränderungen.",
    "Ich rufe Sie diese Woche noch einmal an.",
    "Das haben die Kinder heute richtig gut gemacht."
  ];

  /* ---------- Tipps zur Gegenreaktion (Ähm-Training) ---------- */
  const AEHM_TIPPS = [
    "Statt „ähm“: Mund schließen, kurz durch die Nase einatmen, bewusst eine Pause machen.",
    "Merke dir: Eine Pause ist kein Fehler. Sie wirkt ruhig und denkt mit.",
    "Spürst du ein „ähm“ kommen? Lippen schließen, atmen, dann weitersprechen.",
    "Ein Gedanke fehlt? Sag nichts. Einatmen, Pause, weiter. Zuhörende merken das kaum.",
    "Sprich in kürzeren Sätzen. Am Satzende ist die beste Stelle für eine Atempause.",
    "Ziel ist nicht null „ähm“, sondern jedes Mal ein paar weniger."
  ];

  /* ---------- Themen für das Ähm-Training (62) ----------
     Stufe 1 = leicht (Woche 1 und 2), Stufe 2 = anspruchsvoller */
  const THEMEN = [
    [1, "Erkläre, wie dein perfekter Schultag aussieht."],
    [1, "Beschreibe dein Lieblingsessen so, dass man Hunger bekommt."],
    [1, "Erzähle von deinem letzten Urlaub oder Ausflug."],
    [1, "Erkläre jemandem, wie man eine Tasse Tee oder Kaffee kocht."],
    [1, "Beschreibe den Weg von deiner Haustür zur Schule."],
    [1, "Was machst du am liebsten an einem freien Sonntag?"],
    [1, "Erzähle von einem Tier, das du magst."],
    [1, "Beschreibe dein Klassenzimmer, als würdest du es jemandem am Telefon zeigen."],
    [1, "Was ist dein Lieblingsbuch oder dein Lieblingsfilm und warum?"],
    [1, "Erkläre die Regeln deines Lieblingsspiels."],
    [1, "Wie sieht dein Morgen aus, vom Wecker bis zur Schultür?"],
    [1, "Beschreibe das Wetter heute und was es mit deiner Laune macht."],
    [1, "Erzähle von deinem Lieblingsplatz in der Stadt."],
    [1, "Was würdest du mit einem zusätzlichen freien Tag pro Woche machen?"],
    [1, "Erkläre, wie man Spaghetti kocht."],
    [1, "Erzähle von einem Geschenk, über das du dich richtig gefreut hast."],
    [1, "Beschreibe dein Zuhause anhand von drei Räumen."],
    [1, "Was gefällt dir an deiner Schule am besten?"],
    [1, "Erzähle von deiner Lieblingsjahreszeit."],
    [1, "Welche Hobbys hast du und wie hast du damit angefangen?"],
    [1, "Erkläre, wie man einen Kuchen backt."],
    [1, "Erzähle von einem Ausflug mit einer Klasse."],
    [1, "Beschreibe einen Menschen, den du bewunderst."],
    [1, "Was machst du, wenn du schlechte Laune hast?"],
    [1, "Beschreibe deine Lieblingsmusik, ohne einen Namen zu nennen."],
    [1, "Erzähle, wie du deinen Geburtstag am liebsten feierst."],
    [1, "Erkläre einem Kind, wie man Schuhe bindet."],
    [1, "Erkläre einem Erstklässler, wie man sich in der Pause verhält."],
    [1, "Was war das Schönste an dieser Woche?"],
    [1, "Beschreibe, wie dein perfektes Wochenende aussieht."],
    [1, "Erzähle von einem Ort, an dem du dich richtig wohlfühlst."],
    [1, "Erkläre, wie man sich richtig die Hände wäscht."],
    [1, "Beschreibe eine typische Pause auf dem Schulhof."],
    [1, "Erzähle von einer Mahlzeit, die du gern für Gäste kochst."],
    [1, "Wie bereitest du dich abends auf den nächsten Schultag vor?"],
    [1, "Was war früher dein Lieblingsfach und warum?"],
    [2, "Erkläre, warum Pausen für Kinder wichtig sind."],
    [2, "Was macht für dich eine gute Lehrkraft aus?"],
    [2, "Argumentiere für oder gegen Hausaufgaben in der Grundschule."],
    [2, "Erkläre, warum Lesen wichtig ist."],
    [2, "Was würdest du an deiner Schule als Erstes verändern?"],
    [2, "Beschreibe, wie Inklusion im Schulalltag konkret aussehen kann."],
    [2, "Erkläre einer Kollegin, wie du eine Unterrichtsstunde planst."],
    [2, "Warum ist Handynutzung auch in der Grundschule ein Thema?"],
    [2, "Was kann man tun, wenn zwei Kinder streiten?"],
    [2, "Erkläre, warum Rituale im Klassenraum helfen."],
    [2, "Welche Rolle spielen Eltern für den Schulerfolg?"],
    [2, "Wie gehst du mit Stress im Schulalltag um?"],
    [2, "Was lernen Kinder beim Spielen?"],
    [2, "Erkläre, was dir an deinem Beruf am meisten bedeutet."],
    [2, "Beschreibe eine Situation, in der du etwas völlig Neues gelernt hast."],
    [2, "Was würdest du jungen Kolleginnen und Kollegen raten?"],
    [2, "Erkläre, warum Lob wirkt und wann es übertrieben ist."],
    [2, "Was braucht ein Kind, um sich in der Klasse sicher zu fühlen?"],
    [2, "Wie würdest du Eltern erklären, was Förderung bedeutet?"],
    [2, "Argumentiere: Sollten Kinder in der Schule mehr mitbestimmen?"],
    [2, "Erkläre den Unterschied zwischen Gleichheit und Gerechtigkeit an einem Beispiel aus der Schule."],
    [2, "Was ist dir bei der Zusammenarbeit im Kollegium wichtig?"],
    [2, "Wie könnte der ideale Elternabend aussehen?"],
    [2, "Erkläre, warum Fehler beim Lernen wichtig sind."],
    [2, "Wie sieht eine gute Rückmeldung an ein Kind aus?"],
    [2, "Beschreibe, wie digitale Medien den Unterricht sinnvoll ergänzen können."]
  ];

  /* ---------- Fragen für das Spontantraining (84) ----------
     [Stufe, wer, Text]  Stufe 1 = freundlich (Woche 1 und 2), 2 = normal, 3 = kritisch (ab Woche 3)
     wer: "E" = Eltern fragen, "K" = Kollegium fragt */
  const FRAGEN = [
    // Stufe 1: freundlich
    [1, "E", "Wie macht sich mein Sohn eigentlich in Mathe?"],
    [1, "E", "Wie hat sich meine Tochter in der Klasse eingelebt?"],
    [1, "E", "Mit wem versteht sich mein Kind gut?"],
    [1, "E", "Kann mein Kind zu Hause etwas üben? Was empfehlen Sie?"],
    [1, "E", "Wann ist der nächste Elternsprechtag und wie läuft der ab?"],
    [1, "E", "Was braucht mein Kind für den Ausflug nächste Woche?"],
    [1, "E", "Woran merke ich, dass mein Kind gut gefördert wird?"],
    [1, "E", "Was kann ich tun, damit mein Kind morgens lieber zur Schule geht?"],
    [1, "E", "Wie läuft ein normaler Schultag in Ihrer Klasse eigentlich ab?"],
    [1, "E", "Wie viel Zeit sollte mein Kind für die Hausaufgaben einplanen?"],
    [1, "E", "Was macht mein Kind in der Pause?"],
    [1, "E", "Liest mein Kind schon flüssig?"],
    [1, "E", "Wie erreiche ich Sie am besten, wenn ich eine Frage habe?"],
    [1, "E", "Mein Kind erzählt zu Hause kaum etwas von der Schule. Ist das normal?"],
    [1, "K", "Kannst du morgen spontan meine Vertretung übernehmen?"],
    [1, "K", "Hast du kurz fünf Minuten für mich?"],
    [1, "K", "Wie machst du eigentlich deine Wochenplanung?"],
    [1, "K", "Hast du eine Idee für Material zum Zahlenraum bis 20?"],
    [1, "K", "Wer übernimmt beim Schulfest die Aufsicht?"],
    [1, "K", "Magst du mir erklären, wie du die Lerntagebücher führst?"],
    [1, "K", "Würdest du bei der Einschulungsfeier ein paar Worte sagen?"],
    [1, "K", "Wie ist die Hospitation bei dir gelaufen?"],
    [1, "K", "Hast du Lust, in der Fachkonferenz etwas aus deiner Arbeit vorzustellen?"],
    [1, "K", "Wie war dein Eindruck vom pädagogischen Tag?"],
    [1, "K", "Hast du Tipps für das Elterngespräch, das ich nächste Woche habe?"],
    [1, "K", "Wie planst du die Klassenfahrt?"],
    [1, "K", "Kannst du mich in Mathe einmal beraten?"],
    [1, "K", "Wie läuft es mit deiner neuen Klasse?"],
    // Stufe 2: normal
    [2, "E", "Warum bekommt mein Kind andere Aufgaben als die anderen?"],
    [2, "E", "Warum sitzt mein Kind immer an einem Einzeltisch?"],
    [2, "E", "Ist mein Kind zu langsam für die Klasse?"],
    [2, "E", "Meine Tochter sagt, sie wird in der Pause ausgeschlossen. Was tun Sie dagegen?"],
    [2, "E", "Wieso gibt es so wenig klassische Hausaufgaben?"],
    [2, "E", "Mein Sohn hat sich in der Pause verletzt. Wie konnte das passieren?"],
    [2, "E", "Wird mein Kind mit Nachteilsausgleich im Zeugnis benachteiligt?"],
    [2, "E", "Warum lernen die Kinder nicht mehr Schreibschrift?"],
    [2, "E", "Muss mein Kind wirklich in diese Lerngruppe?"],
    [2, "E", "Wie oft ist die Förderlehrkraft eigentlich in der Klasse?"],
    [2, "E", "Warum bekommt mein Kind keine Noten, die anderen aber schon?"],
    [2, "E", "Wie soll ich mit meinem Kind rechnen üben, wenn ich es selbst nicht verstehe?"],
    [2, "E", "Wie wird entschieden, welche Kinder zusammensitzen?"],
    [2, "E", "Warum schreibt mein Kind so wenige Diktate?"],
    [2, "K", "Was hältst du von der neuen Pausenregelung?"],
    [2, "K", "Warum machst du das im Unterricht anders, als wir es im Jahrgang abgesprochen haben?"],
    [2, "K", "Kannst du bei der Klassenarbeit die Aufsicht übernehmen? Ich habe einen Termin."],
    [2, "K", "Findest du, dass wir zu viele Konferenzen haben?"],
    [2, "K", "Wie siehst du die Zusammenarbeit zwischen Klassenleitung und Förderlehrkraft?"],
    [2, "K", "Könntest du für mich die Moderation beim Elternabend übernehmen?"],
    [2, "K", "Wie gehst du mit Kindern um, die den Unterricht stören?"],
    [2, "K", "Warum differenzierst du so stark? Das ist doch viel Aufwand."],
    [2, "K", "Was sagst du zum neuen Konzept für die Leseförderung?"],
    [2, "K", "Dein Förderplan fehlt noch im Ordner. Wann kommt er?"],
    [2, "K", "Kannst du erklären, warum das Kind einen Nachteilsausgleich bekommt?"],
    [2, "K", "Meinst du, die Klasse schafft das Pensum bis zu den Ferien?"],
    [2, "K", "Wie willst du mit dem Kind umgehen, das ständig aus der Klasse läuft?"],
    // Stufe 3: kritisch
    [3, "E", "Mein Kind geht nicht mehr gern zur Schule. Was machen Sie falsch?"],
    [3, "E", "Warum bekommt mein Kind keine Einzelförderung?"],
    [3, "E", "Ich finde, Inklusion bremst die starken Kinder aus. Was sagen Sie dazu?"],
    [3, "E", "Sie haben meinem Sohn eine schlechte Note gegeben. Das war ungerecht!"],
    [3, "E", "Ich möchte, dass mein Kind in eine andere Klasse wechselt."],
    [3, "E", "Mein Kind wird von einem anderen Kind geschlagen. Ich verlange, dass jetzt etwas passiert."],
    [3, "E", "Warum erfahre ich erst jetzt, dass mein Kind Probleme hat?"],
    [3, "E", "In der Klasse soll ein Kind mit Verhaltensauffälligkeiten sein. Wer ist das?"],
    [3, "E", "Ich habe das Gefühl, Sie verstehen mein Kind nicht."],
    [3, "E", "Ich will mit der Schulleitung sprechen. Sie nehmen mich nicht ernst."],
    [3, "E", "Warum soll mein Kind in den Förderunterricht? Es ist doch ganz normal!"],
    [3, "E", "Mein Ex-Mann verlangt alle Informationen zur Schule. Ich möchte das nicht. Was jetzt?"],
    [3, "E", "Im Internet steht, dass die Methode, die Sie benutzen, veraltet ist."],
    [3, "E", "Das Kind meiner Nachbarin wird besser gefördert als meins."],
    [3, "E", "Sie sind noch ziemlich jung. Haben Sie überhaupt genug Erfahrung?"],
    [3, "E", "Mein Kind hat Angst vor Ihnen."],
    [3, "E", "Warum soll mein Kind mehr Hilfe bekommen als die anderen? Das ist unfair!"],
    [3, "K", "Du hast in der Konferenz meinen Vorschlag abgelehnt. Warum?"],
    [3, "K", "Ich finde, die Förderlehrkräfte tragen im Team zu wenig Verantwortung. Siehst du das auch?"],
    [3, "K", "Können wir die Inklusionsstunden nicht einfach als Vertretung nutzen?"],
    [3, "K", "Warum bist du so oft nicht im Lehrerzimmer?"],
    [3, "K", "Eltern beschweren sich über dich. Weißt du davon?"],
    [3, "K", "Du warst gestern nicht bei der Aufsicht. Was ist passiert?"],
    [3, "K", "Ich habe das Gefühl, du machst weniger als wir anderen. Wie siehst du das?"],
    [3, "K", "Was soll das neue Konzept bringen? Das haben wir doch schon zig Mal versucht."],
    [3, "K", "Findest du nicht, dass die Klasse mit diesem Kind überfordert ist?"],
    [3, "K", "Die Schulleitung will, dass wir mehr dokumentieren. Findest du das richtig?"],
    [3, "K", "Warum muss ich mein Material mit dir teilen?"],
    [3, "K", "Wer ist eigentlich an diesem Konflikt mit den Eltern schuld?"]
  ];

  /* ---------- Antwortstrukturen (täglicher Wechsel, 4er-Rotation) ---------- */
  const STRUKTUREN = [
    {
      id: "prep",
      name: "PREP",
      kurz: "Kernaussage, Begründung, Beispiel, Kernaussage wiederholen",
      schritte: [
        ["Kernaussage", "Sag zuerst in einem Satz, worum es dir geht."],
        ["Begründung", "Warum ist das so?"],
        ["Beispiel", "Ein konkretes Beispiel aus dem Schulalltag."],
        ["Kernaussage wiederholen", "Schließe mit demselben Kern ab."]
      ]
    },
    {
      id: "vgz",
      name: "Vergangenheit, Gegenwart, Zukunft",
      kurz: "Wie war es, wie ist es, wie geht es weiter?",
      schritte: [
        ["Vergangenheit", "Wie war es bisher?"],
        ["Gegenwart", "Wie ist es jetzt?"],
        ["Zukunft", "Wie geht es weiter? Was ist der nächste Schritt?"]
      ]
    },
    {
      id: "bruecke",
      name: "Brückensatz plus Kernaussage",
      kurz: "Erst einen Brückensatz, dann die Kernaussage",
      schritte: [
        ["Brückensatz", "Verschaffe dir Zeit, zum Beispiel mit dem Satz unten."],
        ["Kernaussage", "Dann kommt dein wichtigster Satz."],
        ["Kurz erläutern", "Ein oder zwei Sätze Begründung."]
      ]
    },
    {
      id: "rueckfrage",
      name: "Rückfrage oder Paraphrase",
      kurz: "Erst nachfragen oder die Frage in eigenen Worten zusammenfassen, dann antworten",
      schritte: [
        ["Rückfrage oder Paraphrase", "Zum Beispiel: „Habe ich Sie richtig verstanden, dass …?“"],
        ["Antworten", "Gib erst nach der Bestätigung deine Kernaussage."],
        ["Kurz begründen", "Ein oder zwei Sätze Begründung."]
      ]
    }
  ];

  const BRUECKENSAETZE = [
    "Gute Frage, lassen Sie mich kurz überlegen.",
    "Danke, dass Sie das ansprechen. Dazu möchte ich Folgendes sagen.",
    "Das ist ein wichtiger Punkt, auf den ich gern eingehe.",
    "Ich verstehe Ihre Sorge. Lassen Sie mich das kurz einordnen.",
    "Einen Moment, ich ordne kurz meine Gedanken.",
    "Dazu gibt es einen Punkt, der mir besonders wichtig ist.",
    "Schön, dass Sie danach fragen.",
    "Das lässt sich gut erklären. Kurz zusammengefasst:"
  ];

  const RUECKFRAGEN = [
    "Habe ich Sie richtig verstanden, dass …?",
    "Sie möchten also wissen, ob …?",
    "Wenn ich es richtig verstehe, geht es Ihnen um …?",
    "Meinen Sie damit, dass …?",
    "Darf ich kurz nachfragen: Geht es Ihnen darum, dass …?"
  ];

  /* ---------- Selbstbewertung ---------- */
  const BEWERTUNG = [
    ["kern", "Kernaussage am Anfang?"],
    ["tempo", "Ruhiges Tempo?"],
    ["fuell", "Wenige Füllwörter?"],
    ["sicher", "Sicher gewirkt?"],
    ["deutlich", "Deutlich gesprochen?"],
    ["endungen", "Endungen hörbar?"],
    ["zeit", "Habe ich mir Zeit verschafft, bevor ich geantwortet habe?"]
  ];

  /* ---------- Wortschatz: Allerweltswort und Alternativen (46) ---------- */
  const WOERTER = [
    ["machen", ["herstellen", "ausführen", "erledigen", "gestalten", "bewirken", "durchführen"]],
    ["gut", ["hilfreich", "gelungen", "angenehm", "zuverlässig", "überzeugend", "wertvoll"]],
    ["sagen", ["erwähnen", "betonen", "erklären", "anmerken", "äußern", "mitteilen"]],
    ["Sache", ["Angelegenheit", "Thema", "Anliegen", "Aspekt", "Vorgang", "Punkt"]],
    ["schlecht", ["mangelhaft", "ungünstig", "unzureichend", "schwierig", "problematisch"]],
    ["tun", ["unternehmen", "leisten", "umsetzen", "handeln", "ergreifen"]],
    ["Ding", ["Gegenstand", "Material", "Hilfsmittel", "Objekt", "Werkzeug"]],
    ["Zeug", ["Material", "Unterlagen", "Ausrüstung", "Utensilien", "Gegenstände"]],
    ["viel", ["reichlich", "zahlreich", "erheblich", "umfangreich", "beträchtlich"]],
    ["sehr", ["äußerst", "besonders", "außerordentlich", "ausgesprochen", "überaus"]],
    ["wichtig", ["entscheidend", "bedeutsam", "wesentlich", "zentral", "relevant", "vorrangig"]],
    ["kriegen", ["erhalten", "bekommen", "erreichen", "gewinnen", "erlangen"]],
    ["geben", ["überreichen", "bereitstellen", "anbieten", "vermitteln", "übergeben"]],
    ["nehmen", ["ergreifen", "annehmen", "auswählen", "entnehmen", "verwenden"]],
    ["Problem", ["Schwierigkeit", "Herausforderung", "Hindernis", "Engpass", "Konflikt", "Belastung"]],
    ["Idee", ["Vorschlag", "Ansatz", "Einfall", "Konzept", "Anregung"]],
    ["Thema", ["Gegenstand", "Schwerpunkt", "Fragestellung", "Anliegen", "Inhalt"]],
    ["schön", ["ansprechend", "gelungen", "angenehm", "erfreulich", "wohltuend"]],
    ["toll", ["hervorragend", "großartig", "beeindruckend", "erfreulich", "ausgezeichnet"]],
    ["interessant", ["aufschlussreich", "spannend", "bemerkenswert", "fesselnd", "lehrreich"]],
    ["einfach", ["unkompliziert", "leicht", "übersichtlich", "verständlich", "mühelos"]],
    ["schwierig", ["anspruchsvoll", "herausfordernd", "komplex", "kompliziert", "heikel", "mühsam"]],
    ["groß", ["bedeutend", "umfangreich", "beträchtlich", "gewaltig", "erheblich"]],
    ["klein", ["gering", "knapp", "kompakt", "überschaubar", "winzig"]],
    ["Leute", ["Menschen", "Beteiligte", "Personen", "Kolleginnen und Kollegen", "Eltern"]],
    ["manchmal", ["gelegentlich", "zeitweise", "hin und wieder", "mitunter", "vereinzelt"]],
    ["immer", ["stets", "jederzeit", "durchgehend", "regelmäßig", "ausnahmslos"]],
    ["oft", ["häufig", "regelmäßig", "wiederholt", "immer wieder", "öfter"]],
    ["denken", ["überlegen", "annehmen", "vermuten", "meinen", "erwägen", "bedenken"]],
    ["finden", ["empfinden", "einschätzen", "beurteilen", "bewerten", "halten für"]],
    ["brauchen", ["benötigen", "erfordern", "voraussetzen", "angewiesen sein auf"]],
    ["helfen", ["unterstützen", "begleiten", "entlasten", "fördern", "beistehen"]],
    ["zeigen", ["demonstrieren", "veranschaulichen", "darstellen", "verdeutlichen", "vorführen"]],
    ["sehen", ["bemerken", "beobachten", "feststellen", "erkennen", "wahrnehmen"]],
    ["kommen", ["eintreffen", "erscheinen", "ankommen", "vorbeikommen", "hinzukommen"]],
    ["gehen", ["sich begeben", "aufbrechen", "verlaufen", "funktionieren", "vorgehen"]],
    ["Frage", ["Anliegen", "Rückfrage", "Anfrage", "Fragestellung", "Bedenken"]],
    ["Fehler", ["Versehen", "Irrtum", "Missverständnis", "Schwachstelle", "Unstimmigkeit"]],
    ["anders", ["abweichend", "unterschiedlich", "verschieden", "alternativ", "individuell"]],
    ["ändern", ["anpassen", "verändern", "umstellen", "überarbeiten", "optimieren", "korrigieren"]],
    ["wollen", ["beabsichtigen", "anstreben", "planen", "wünschen", "vorhaben"]],
    ["müssen", ["erforderlich sein", "notwendig sein", "unumgänglich sein", "verpflichtet sein"]],
    ["lernen", ["aneignen", "erwerben", "einüben", "verinnerlichen", "erarbeiten", "begreifen"]],
    ["reden", ["sprechen", "sich austauschen", "erörtern", "besprechen", "darlegen"]],
    ["nett", ["freundlich", "zuvorkommend", "herzlich", "hilfsbereit", "aufgeschlossen"]],
    ["blöd", ["ärgerlich", "unglücklich", "ungünstig", "unerfreulich", "ungeschickt"]],
    ["echt", ["wirklich", "tatsächlich", "ehrlich", "authentisch", "aufrichtig"]]
  ];

  /* ---------- Alltags-Challenges (wöchentlich, 22) ---------- */
  const CHALLENGES = [
    "Melde dich in der Konferenz einmal nach PREP zu Wort.",
    "Fasse bei jedem spontanen Elterngespräch die Frage zuerst zusammen: „Habe ich Sie richtig verstanden, dass …?“",
    "Mach vor deiner ersten Antwort in einem Gespräch bewusst eine kurze Pause.",
    "Beginne drei Antworten in dieser Woche mit der Kernaussage.",
    "Ersetze in Gesprächen mit Kolleginnen und Kollegen jedes „ähm“ durch eine Atempause.",
    "Sprich in der Pause einmal bewusst langsamer als sonst.",
    "Beende eine Wortmeldung in der Konferenz mit einem klaren Schlusssatz, der die Kernaussage wiederholt.",
    "Nutze einmal einen Brückensatz, bevor du auf eine überraschende Frage antwortest.",
    "Gib heute einem Kind oder einem Elternteil ein konkretes Lob mit Beispiel.",
    "Stelle in einer Besprechung eine Frage, die mit „Wie“ oder „Was“ beginnt.",
    "Bitte einmal um Bedenkzeit: „Dazu möchte ich kurz nachdenken.“",
    "Erzähle einer Kollegin in drei Sätzen (Vergangenheit, Gegenwart, Zukunft) von einem Kind, dessen Entwicklung dich freut.",
    "Verwende in Gesprächen ein neues Wort aus dem Wortschatz-Training.",
    "Zähle in einem Gespräch heimlich deine Füllwörter, ohne etwas zu ändern.",
    "Begrüße die Klasse einmal bewusst laut und deutlich und mach nach dem ersten Satz eine Pause.",
    "Sag im Elterngespräch den wichtigsten Satz zuerst und erst danach die Details.",
    "Beantworte eine kritische Frage ruhig: erst Verständnis zeigen, dann die Sachlage nennen.",
    "Bitte eine vertraute Kollegin um Rückmeldung zu deinem Sprechtempo.",
    "Nimm vor jedem Gespräch einen tiefen Atemzug: 4 Sekunden ein, 6 Sekunden aus.",
    "Fasse das Ergebnis eines Gesprächs am Ende in einem Satz zusammen.",
    "Halte bei einer Wortmeldung Blickkontakt bis zum Ende des Satzes.",
    "Übe auf dem Heimweg laut die Antwort auf eine Frage, die dich heute überrascht hat."
  ];

  window.ACDATA = {
    CFG, BASIS_THEMA, ZUNGENBRECHER, STIMMSAETZE, AEHM_TIPPS, THEMEN, FRAGEN,
    STRUKTUREN, BRUECKENSAETZE, RUECKFRAGEN, BEWERTUNG, WOERTER, CHALLENGES
  };
})();
