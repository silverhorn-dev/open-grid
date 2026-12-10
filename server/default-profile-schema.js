// ================= STANDARD-PROFIL-SCHEMA (Dating: Entdecken + Event) =================
// Gilt ohne PROFILE_SCHEMA. Die ersten zehn Felder gibt es seit dem Start: Schluessel, Optionswerte und IDs
// (1-10 = fruehere Position) bleiben, damit gespeicherte Profile und "Nur zeigen fuer"-Regeln gueltig
// bleiben. Neue Felder haben feste IDs ab 11 (Board T42); Optionen als { id, value, label }.
// Gesundheit ist standardmaessig nur fuer Matches sichtbar (jeder kann strenger stellen). Viele
// Auswahlfelder sind nicht filterbar (`filterable: false`), sonst wuerden Grid-Filter und
// "Nur zeigen fuer" unuebersichtlich.

const text = (de, en) => ({ de, en });
// [Wert, de, en] -> Optionen mit fester ID (Reihenfolge = ID, nur hinten anfuegen).
const options = list => list.map(([value, de, en], index) => ({ id: index + 1, value, label: text(de, en ?? value) }));
// [ID, Wert, de, en] -> Optionen mit ausdruecklicher ID (wenn Optionen entfernt oder verschoben wurden).
const fixedOptions = list => list.map(([id, value, de, en]) => ({ id, value, label: text(de, en ?? value) }));

export const defaultDatingSchema = [
    // ----- Ueber mich -----
    { id: 1, key: 'displayName', section: text('Über mich', 'About me'), label: text('Anzeigename', 'Display name'), type: 'string', required: true, maxLength: 40, default: 'Alex' },
    { id: 2, key: 'age', label: text('Alter', 'Age'), type: 'number', min: 18, max: 99, default: 26 },
    {
        id: 11, key: 'pronouns', label: text('Pronomen', 'Pronouns'), type: 'select', filterable: false,
        options: options([['he/him', 'er/ihm'], ['she/her', 'sie/ihr'], ['they/them', 'they/them'], ['he/they', 'er/they'], ['she/they', 'sie/they'], ['any', 'egal', 'any'], ['ask', 'frag mich', 'ask me']])
    },
    {
        id: 12, key: 'gender', label: text('Geschlecht', 'Gender'), type: 'select',
        options: options([['man', 'Mann', 'Man'], ['trans-man', 'Trans Mann', 'Trans man'], ['trans-woman', 'Trans Frau', 'Trans woman'], ['woman', 'Frau', 'Woman'], ['non-binary', 'Nicht-binär', 'Non-binary'], ['genderqueer', 'Genderqueer'], ['other', 'Anders', 'Other']])
    },
    { id: 10, key: 'bio', label: text('Über mich', 'About me'), type: 'description', maxLength: 2000, default: text('Hey, ich nutze OpenGrid.', 'Hey, I am using OpenGrid.') },

    // ----- Koerper -----
    { id: 4, key: 'height', section: text('Körper', 'Body'), label: text('Größe', 'Height'), type: 'measure', unit: 'cm', min: 120, max: 230 },
    { id: 5, key: 'weight', label: text('Gewicht', 'Weight'), type: 'measure', unit: 'kg', min: 35, max: 250 },
    { id: 6, key: 'bodyType', label: text('Körperbau', 'Body type'), type: 'select', options: ['Slim', 'Average', 'Athletic', 'Muscular', 'Stocky', 'Large'] },
    { id: 7, key: 'tribes', label: text('Tribes', 'Tribes'), type: 'multiselect', options: ['Bear', 'Clean-cut', 'Daddy', 'Geek', 'Jock', 'Leather', 'Otter', 'Rugged', 'Trans', 'Twink', 'Femme'] },

    // ----- Suche -----
    { id: 8, key: 'lookingFor', section: text('Suche', 'Looking for'), label: text('Sucht nach', 'Looking for'), type: 'multiselect', options: ['Chat', 'Dates', 'Friends', 'Relationship', 'Right now', 'Networking'] },
    { id: 3, key: 'role', label: text('Position / Rolle', 'Position / Role'), type: 'select', options: ['Top', 'Bottom', 'Versatile', 'Side'], default: 'Versatile' },
    { id: 13, key: 'seekingAge', label: text('Sucht Alter', 'Age range wanted'), type: 'range', min: 18, max: 99, hint: text('Von–bis in Jahren, eine Seite darf leer bleiben', 'From–to in years, one side may stay empty') },
    {
        id: 14, key: 'meetAt', label: text('Treffen', 'Meet at'), type: 'multiselect', filterable: false,
        options: options([['my-place', 'bei mir', 'my place'], ['your-place', 'bei dir', 'your place'], ['hotel', 'Hotel', 'hotel'], ['public', 'öffentlicher Ort', 'public place'], ['not-yet', 'erst mal schreiben', 'chat first']])
    },
    { id: 9, key: 'relationship', label: text('Beziehungsstatus', 'Relationship status'), type: 'select', options: ['Single', 'Dating', 'Committed', 'Open relationship', 'Married', 'Partnered'] },
    {
        id: 15, key: 'goals', label: text('Ziele', 'Goals'), type: 'multiselect', filterable: false,
        options: options([['long-term', 'feste Beziehung', 'long-term relationship'], ['short-term', 'etwas Lockeres', 'something casual'], ['friendship', 'Freundschaft', 'friendship'], ['marriage', 'Heiraten', 'marriage'], ['figuring-out', 'weiß ich noch nicht', 'still figuring it out']])
    },
    {
        id: 16, key: 'kids', label: text('Kinder', 'Kids'), type: 'select', filterable: false,
        options: options([['have', 'habe Kinder', 'have kids'], ['want', 'möchte Kinder', 'want kids'], ['dont-want', 'möchte keine', "don't want kids"], ['open', 'offen', 'open'], ['not-sure', 'weiß nicht', 'not sure']])
    },

    // ----- Chat & Bilder -----
    {
        id: 17, key: 'communication', section: text('Chat & Bilder', 'Chat & pictures'), label: text('Kommunikationsstil', 'Communication style'), type: 'multiselect', filterable: false,
        options: options([['texter', 'schreibe viel', 'big texter'], ['voice', 'Sprachnachrichten', 'voice messages'], ['calls', 'lieber telefonieren', 'phone calls'], ['video', 'Videoanrufe', 'video calls'], ['in-person', 'lieber persönlich', 'in person'], ['slow', 'antworte langsam', 'slow replier'], ['fast', 'antworte schnell', 'fast replier']])
    },
    {
        id: 22, key: 'nsfwPictures', label: text('NSFW-Bilder', 'NSFW pictures'), type: 'select',
        options: options([['never', 'nie', 'never'], ['not-first', 'nicht als Erstes', 'not at first'], ['yes', 'gern', 'yes']])
    },

    // ----- Safer Sex & Gesundheit (nur Matches) -----
    {
        id: 18, key: 'hivStatus', section: text('Safer Sex & Gesundheit', 'Safer sex & health'), label: text('HIV-Status', 'HIV status'), type: 'select', visibility: 'matches', filterable: false,
        options: options([['negative', 'negativ', 'negative'], ['negative-prep', 'negativ, nehme PrEP', 'negative, on PrEP'], ['positive', 'positiv', 'positive'], ['undetectable', 'positiv, nicht nachweisbar (U=U)', 'positive, undetectable (U=U)'], ['unknown', 'weiß nicht', "don't know"]])
    },
    {
        id: 19, key: 'lastTested', label: text('Letzter Test', 'Last tested'), type: 'select', visibility: 'matches', filterable: false,
        options: options([['under-3m', 'unter 3 Monaten', 'under 3 months'], ['3-6m', '3–6 Monate', '3–6 months'], ['6-12m', '6–12 Monate', '6–12 months'], ['over-1y', 'über ein Jahr', 'over a year'], ['never', 'noch nie', 'never']])
    },
    {
        id: 20, key: 'saferSex', label: text('Safer Sex', 'Safer sex'), type: 'select', visibility: 'matches', filterable: false,
        options: options([['condoms', 'immer Kondom', 'always condoms'], ['prep', 'PrEP', 'PrEP'], ['depends', 'kommt drauf an', 'depends'], ['talk', 'lass uns reden', "let's talk"]])
    },
    {
        id: 21, key: 'vaccinations', label: text('Impfungen', 'Vaccinations'), type: 'multiselect', visibility: 'matches', filterable: false,
        options: options([['mpox', 'Mpox'], ['hep-a', 'Hepatitis A'], ['hep-b', 'Hepatitis B'], ['hpv', 'HPV'], ['meningococcal', 'Meningokokken', 'Meningococcal']])
    },

    // ----- Lifestyle -----
    { id: 23, key: 'smoker', section: text('Lifestyle', 'Lifestyle'), label: text('Raucher', 'Smoker'), type: 'boolean' },
    {
        id: 24, key: 'smokingHow', label: text('Wie oft?', 'How often?'), type: 'select', filterable: false, showIf: { field: 'smoker', equals: true },
        options: options([['occasionally', 'ab und zu', 'occasionally'], ['socially', 'beim Feiern', 'socially'], ['daily', 'täglich', 'daily']])
    },
    {
        id: 25, key: 'alcohol', label: text('Alkohol', 'Alcohol'), type: 'select', filterable: false,
        options: options([['never', 'nie', 'never'], ['rarely', 'selten', 'rarely'], ['socially', 'gesellig', 'socially'], ['often', 'oft', 'often']])
    },
    {
        id: 26, key: 'languages', label: text('Sprachen', 'Languages'), type: 'multiselect', filterable: false,
        options: options([['de', 'Deutsch', 'German'], ['en', 'Englisch', 'English'], ['fr', 'Französisch', 'French'], ['es', 'Spanisch', 'Spanish'], ['it', 'Italienisch', 'Italian'], ['tr', 'Türkisch', 'Turkish'], ['ar', 'Arabisch', 'Arabic'], ['pl', 'Polnisch', 'Polish'], ['ru', 'Russisch', 'Russian'], ['pt', 'Portugiesisch', 'Portuguese'], ['nl', 'Niederländisch', 'Dutch'], ['other', 'andere', 'other']])
    },
    {
        id: 27, key: 'pets', label: text('Haustiere', 'Pets'), type: 'multiselect', filterable: false,
        options: options([['dog', 'Hund', 'dog'], ['cat', 'Katze', 'cat'], ['other', 'andere', 'other'], ['none', 'keine', 'none'], ['allergic', 'allergisch', 'allergic']])
    },

    // ----- Hobbys & Interessen -----
    // Hobbys = was man tut, Interessen = Themen. "interests" hatte anfangs beides: dortige Hobby-Optionen
    // (IDs 1-4, 6, 8-11, 16-19, 21) sind nach "hobbies" gewandert, ihre IDs werden nie neu vergeben.
    {
        id: 34, key: 'hobbies', section: text('Hobbys & Interessen', 'Hobbies & interests'), label: text('Hobbys', 'Hobbies'), type: 'multiselect', filterable: false,
        options: options([['cooking', 'Kochen', 'cooking'], ['baking', 'Backen', 'baking'], ['travel', 'Reisen', 'travel'], ['gaming', 'Gaming', 'gaming'], ['reading', 'Lesen', 'reading'], ['writing', 'Schreiben', 'writing'], ['photography', 'Fotografie', 'photography'], ['drawing', 'Zeichnen & Malen', 'drawing & painting'], ['making-music', 'Musik machen', 'making music'], ['singing', 'Singen', 'singing'], ['dancing', 'Tanzen', 'dancing'], ['theatre', 'Theater', 'theatre'], ['cinema', 'Kino', 'cinema'], ['concerts', 'Konzerte', 'concerts'], ['festivals', 'Festivals', 'festivals'], ['clubbing', 'Feiern gehen', 'clubbing'], ['bars', 'Bars & Cafés', 'bars & cafés'], ['camping', 'Camping', 'camping'], ['gardening', 'Garten', 'gardening'], ['diy', 'Basteln & DIY', 'crafts & DIY'], ['board-games', 'Brettspiele', 'board games'], ['pen-and-paper', 'Pen & Paper', 'tabletop RPGs'], ['cosplay', 'Cosplay', 'cosplay'], ['collecting', 'Sammeln', 'collecting'], ['shopping', 'Shopping', 'shopping'], ['meditation', 'Meditation', 'meditation'], ['volunteering', 'Ehrenamt', 'volunteering'], ['languages', 'Sprachen lernen', 'learning languages']])
    },
    {
        id: 28, key: 'interests', label: text('Interessen', 'Interests'), type: 'multiselect', filterable: false,
        options: [
            ...fixedOptions([[5, 'art', 'Kunst', 'art'], [7, 'nature', 'Natur & Umwelt', 'nature & environment'], [12, 'fashion', 'Mode', 'fashion'], [13, 'tech', 'Technik', 'tech'], [14, 'science', 'Wissenschaft', 'science'], [15, 'politics', 'Politik', 'politics'], [20, 'cars', 'Autos & Motorräder', 'cars & motorbikes']]),
            ...fixedOptions([[22, 'history', 'Geschichte', 'history'], [23, 'psychology', 'Psychologie', 'psychology'], [24, 'philosophy', 'Philosophie', 'philosophy'], [25, 'spirituality', 'Spiritualität', 'spirituality'], [26, 'animals', 'Tiere', 'animals'], [27, 'food', 'Essen & Trinken', 'food & drinks'], [28, 'design', 'Design & Architektur', 'design & architecture'], [29, 'queer', 'Queere Kultur & Community', 'queer culture & community'], [30, 'activism', 'Aktivismus', 'activism'], [31, 'space', 'Weltraum', 'space'], [32, 'finance', 'Wirtschaft & Finanzen', 'business & finance']])
        ]
    },
    {
        id: 29, key: 'music', label: text('Musik', 'Music'), type: 'multiselect', filterable: false,
        options: options([['pop', 'Pop'], ['rock', 'Rock'], ['hip-hop', 'Hip-Hop'], ['rnb', 'R&B'], ['electronic', 'Elektro', 'Electronic'], ['techno', 'Techno'], ['house', 'House'], ['indie', 'Indie'], ['metal', 'Metal'], ['jazz', 'Jazz'], ['classical', 'Klassik', 'Classical'], ['schlager', 'Schlager'], ['k-pop', 'K-Pop'], ['latin', 'Latin'], ['country', 'Country'], ['punk', 'Punk']])
    },
    {
        id: 30, key: 'screen', label: text('Filme, Serien & Anime', 'Films, series & anime'), type: 'multiselect', filterable: false,
        options: options([['action', 'Action'], ['comedy', 'Komödie', 'Comedy'], ['drama', 'Drama'], ['horror', 'Horror'], ['sci-fi', 'Sci-Fi'], ['fantasy', 'Fantasy'], ['romance', 'Romantik', 'Romance'], ['documentary', 'Doku', 'Documentary'], ['thriller', 'Thriller'], ['true-crime', 'True Crime'], ['reality', 'Reality-TV'], ['anime', 'Anime'], ['animation', 'Animation']])
    },
    { id: 31, key: 'favorites', label: text('Lieblingsfilme, -serien & -animes', 'Favourite films, series & anime'), type: 'tag', maxLength: 300, placeholder: text('z. B. Heartstopper, Spirited Away', 'e.g. Heartstopper, Spirited Away'), hint: text('Mit Komma trennen', 'Separate with commas') },

    // ----- Sport -----
    {
        id: 32, key: 'sports', section: text('Sport', 'Sports'), label: text('Sportarten', 'Sports'), type: 'multiselect', filterable: false,
        options: options([['gym', 'Fitnessstudio', 'gym'], ['running', 'Laufen', 'running'], ['cycling', 'Radfahren', 'cycling'], ['swimming', 'Schwimmen', 'swimming'], ['football', 'Fußball', 'football'], ['volleyball', 'Volleyball'], ['tennis', 'Tennis'], ['climbing', 'Klettern', 'climbing'], ['martial-arts', 'Kampfsport', 'martial arts'], ['yoga', 'Yoga'], ['hiking', 'Wandern', 'hiking'], ['winter', 'Ski & Snowboard', 'skiing & snowboarding'], ['dance', 'Tanzen', 'dance'], ['team', 'Mannschaftssport', 'team sports'], ['none', 'kein Sport', 'no sports']])
    },
    {
        id: 33, key: 'sportFrequency', label: text('Wie oft Sport?', 'How often?'), type: 'select', filterable: false,
        options: options([['never', 'nie', 'never'], ['sometimes', 'ab und zu', 'sometimes'], ['weekly', 'jede Woche', 'weekly'], ['often', 'mehrmals pro Woche', 'several times a week'], ['daily', 'täglich', 'daily']])
    }
];
