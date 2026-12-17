# SOFFLOPPET – TEKNISK SPECIFIKATION v0.1

Status: Förslag för implementation med Claude Code. Datum: 2026-11-18.

# 1\. Syfte och avgränsning

Bygg en svensk, mobilanpassad webbplats för ett fiktivt motionslopp på 0 meter. Besökare ska kunna anmäla sig gratis, få ett personligt startnummer och ladda ned ett utskrivbart startbevis. Webbplatsen ska se ut som en seriös tävlingsarrangör; humorn finns i innehållet. Första versionen ska vara liten och billig men datamodellen ska stödja återkommande evenemang och deltagande över flera år.  
Inom MVP: startsida, lista/visning av evenemang, anmälningsformulär, bekräftelsesida, privat återbesökslänk, PDF-startbevis och nummerlapp, enkel administrativ seedning av evenemang, grundläggande integritetsskydd. Julklappsversion ska kunna genereras från samma anmälan.  
Utanför MVP: betalningar, användarkonton, e-postutskick, offentliga resultatlistor, diplomlogik, veteranutmärkelser, flerspråkighet och avancerad administration. Förbered modellen men implementera inte funktionerna nu.

# 2\. Föreslagen teknik

Cloudflare Workers med TypeScript och statiska assets i samma applikation. Cloudflare D1 för SQLite-kompatibel persistent data. PDF med pdf-lib eller annat bibliotek som fungerar i Workers runtime utan native dependencies. Wrangler för lokal utveckling, migrationshantering och deploy. GitHub som källkodslager och GitHub Actions för CI. Använd ett lättviktigt webbramverk endast om det minskar komplexiteten; undvik tung SPA och separat API-tjänst.  
Mål: en deploybar applikation, ingen container eller egen server. Verifiera aktuella Cloudflare-kvoter, runtime-begränsningar, PDF-bibliotekets kompatibilitet och kostnader innan implementation. Dokumentera eventuella avvikelser från denna arkitektur.

# 3\. Funktionella krav

FR-01 Startsida: tydlig presentation av Soffloppet, kommande/aktuellt evenemang och knapp för gratis anmälan.  
FR-02 Evenemang: titel, år, slug, beskrivning, start- och slutdatum, status (draft/open/closed) samt valbara tävlingsklasser. Datum lagras som ISO-format och visas på svenska.  
FR-03 Anmälan: deltagarnamn (obligatoriskt), tävlingsklass (obligatoriskt), valfritt hälsnings-/mottagarnamn för gåvoutskrift. Ingen e-post krävs. Validering både i klient och på server. Bekräfta att den som anmäler har rätt att ange namnet.  
FR-04 Vid lyckad anmälan tilldelas ett unikt, oföränderligt startnummer inom evenemanget. Dubbla samtidiga anmälningar får aldrig samma nummer. Nummer kan vara separat från framtida permanent deltagar-ID.  
FR-05 Efter anmälan visas en bekräftelsesida med deltagarnamn, evenemang, klass och länkar till PDF. En privat, svårgissad återbesökslänk visas och kan kopieras. Länken ska inte exponeras i offentliga listor, loggar eller analysverktyg.  
FR-06 PDF: generera vid begäran, inte lagra i databasen. Minst startbevis A4 och nummerlapp A5/A4. Stöd svenska tecken och inbäddade typsnitt med tillåten licens. Utskriften ska fungera i svartvitt och på mobil. Gåvovariant använder samma registrering.  
FR-07 Inga publika namn- eller resultatlistor i MVP. En framtida publik profil kräver uttryckligt separat samtycke.  
FR-08 Evenemang ska kunna skapas med seeddata och migrations-/administrationskommando utan att behöva ändra applikationskod.

# 4\. Datamodell (förslag)

participants: id (UUID/ULID), display\_name, created\_at, updated\_at. Inget krav på e-post eller konto. Permanent deltagarnummer införs först när identitet/återkomst har definierats.  
events: id, slug (unique), title, year, description, starts\_on, ends\_on, status, created\_at, updated\_at.  
race\_classes: id, event\_id, code, label, sort\_order. Unik (event\_id, code).  
registrations: id, event\_id, participant\_id, race\_class\_id, bib\_number, public\_id, access\_token\_hash, gift\_recipient\_name (nullable), created\_at, cancelled\_at (nullable), publication\_consent (default false). Unik (event\_id, bib\_number). Index för uppslag och listning per evenemang.  
bib\_counters eller motsvarande transaktionssäker nummerallokering per evenemang. Implementationen ska bevisa att samtidiga registreringar inte kan ge nummerkonflikt med D1:s faktiska transaktions-/batchsemantik. Alternativt använd unik constraint och kontrollerade retries. Ingen MAX(bib\_number)+1 utan samtidighetsskydd.  
Deltagare och registrering hålls separata även om MVP skapar en ny participant för varje registrering. Slå inte automatiskt ihop personer utifrån namn; två personer kan heta samma sak. Framtida kontokoppling får bli ett separat, verifierat flöde.

# 5\. Säkerhet och integritet

Använd kryptografiskt slumpade åtkomsttoken med minst 128 bitars entropi. Lagra endast hash av token i databasen. En token ger åtkomst enbart till den aktuella anmälan. Använd no-store på privata sidor och PDF-svar, Referrer-Policy: no-referrer, lämplig Content-Security-Policy och säker hantering av URL:er. Undvik att skicka token till tredjepartsresurser eller loggar.  
En privat länk är en bearer credential, inte stark identitetsverifiering. Den får därför inte användas för att ge åtkomst till andra registreringar, byta ägarskap eller slå ihop deltagare. Visa en varning om att den som har länken kan se uppgifterna. Planera för återkallelse/radering av registrering.  
Dataminimering: lagra endast uppgifter som behövs. Ingen spårning eller tredjepartsanalys i MVP. Rate limiting och bot-/missbruksskydd på registrering och PDF-endpoints, utan att blockera normal användning. Begränsa textlängd, escape HTML, parameterisera SQL, hantera CSRF om cookiebaserade sessioner senare införs. Lägg till enkel policy för integritet, lagringstid och raderingskontakt innan publik lansering.

# 6\. URL:er och API

GET / – startsida; GET /lopp/:slug – evenemang; GET /lopp/:slug/anmalan – formulär; POST /lopp/:slug/anmalan – skapa anmälan; GET /anmalan/:publicId?token=… – privat bekräftelse; GET /anmalan/:publicId/startbevis.pdf?token=… – PDF; GET /anmalan/:publicId/nummerlapp.pdf?token=… – PDF.  
Föredra serverrenderade HTML-sidor och vanliga formulär framför ett separat JSON-API i MVP. Om token i querystring används ska skydden ovan implementeras; överväg token i URL-fragment med efterföljande utbyte mot kortlivad säker cookie för att minska läckagerisk. Välj en konsekvent lösning och dokumentera avvägningen.

# 7\. PDF och grafisk profil

Utseende: mörkblått, vitt och diskret ljusblått; modern sans-serif; formell idrottsprofil. Layout och typografi ska återanvändas mellan webbsidor och PDF så långt det är praktiskt. Generera från strukturerade data, inte HTML-skärmdumpar. Testa utskrift på A4/A5, svenska tecken, långa namn och svartvitt. Lägg in tydlig men diskret information om att arrangemanget är fiktivt där det behövs för att undvika vilseledande intryck.

# 8\. Repo och lokal utveckling

Föreslagen struktur: src/ (routes, domain, db, pdf, views), public/ (CSS/assets), migrations/, scripts/, tests/, .github/workflows/, README.md, wrangler.jsonc, package.json, tsconfig.json. Anpassa efter valt ramverk; håll domänlogik, lagring och rendering åtskilda utan överdrivna abstraktionslager.  
README ska beskriva förutsättningar, npm install, lokal D1-migrering, seedning, npm run dev, npm test och deployment. Lägg till .env.example eller .dev.vars.example utan hemligheter. Dokumentera hur staging/production separeras och hur D1-migreringar appliceras säkert.

# 9\. Tester och kvalitet

Automatiska tester för validering, stängda evenemang, startnummerallokering, tokenbehörighet, samtidiga anmälningar, PDF-generering och svenska tecken. Integrationstester ska använda lokal D1/Wrangler-kompatibel miljö, inte enbart mockad SQL. Smoke test för startsida, anmälan och nedladdad PDF. Kontrollera PDF-header, MIME-type och sidstorlek. Kör lint, typkontroll, tester och build i CI.  
Grundläggande tillgänglighet: semantisk HTML, tangentbordsnavigering, etiketter, kontrast och tydliga felmeddelanden. Mobil först. Inga externa font-/script-CDN som standard. Säkerställ att upprepade POST-anrop inte ger oavsiktliga dubbletter (idempotency key eller motsvarande).

# 10\. Drift, kostnad och återställning

Första målet är att hålla sig inom Cloudflares gratisnivå, utan garanti att all framtida trafik ryms där. Dokumentera faktiska plan- och kvotgränser innan lansering. Sätt kostnads-/användningsövervakning där plattformen stödjer det. Separera dev och prod. Håll hemligheter i Cloudflare/GitHub secrets, aldrig i Git.  
Planera D1-backup/export och testad återställning, inte bara databas-migreringar. Logga tekniska fel utan namn eller privata token. Lägg till hälsokontroll och enkel övervakning. För trafiktoppar: cacha publika sidor och statiska filer, men aldrig privata bekräftelser eller PDF med personuppgifter.

# 11\. Genomförande i etapper

Steg 1: skapa repo, Wrangler-konfiguration, D1-schema/migreringar, seeddata, lokal utvecklingsmiljö och CI.  
Steg 2: implementera startsida, evenemangssida, formulär, anmälan, unik nummerallokering och privat återbesök.  
Steg 3: implementera PDF-startbevis, nummerlapp och gåvovariant samt automatiska PDF-tester.  
Steg 4: säkerhet, tillgänglighet, integritetstexter, backup/restore, staging, deployment och manuell acceptanskontroll.  
Steg 5 (senare): diplom, resultatmodell, flera evenemang per år, återkommande deltagare, eventuella konton och samtyckesbaserad publik resultatlista.

# 12\. Acceptanskriterier för MVP

En besökare kan från mobil anmäla sig till ett öppet evenemang och ladda ned ett personligt startbevis utan konto eller betalning. Två samtidiga anmälningar får aldrig samma startnummer. Privat länk ger endast åtkomst till rätt registrering. PDF fungerar på A4/A5 och med å, ä, ö. Testsvit och CI är gröna. Projektet går att köra lokalt och driftsätta med dokumenterade kommandon. D1 kan återställas från en testad backup. Inga namn visas offentligt utan samtycke.

# 13\. Instruktion till Claude Code

Börja med att granska denna specifikation kritiskt mot Cloudflares aktuella runtime och D1-funktioner. Identifiera högst fem blockerande oklarheter och föreslå annars rimliga standardval. Leverera en kort implementationsplan innan du skriver kod. Bygg sedan vertikala, körbara delar med tester. Föredra enkel, begriplig kod och få beroenden. Ändra inte scope eller inför tjänster som kostar pengar utan godkännande. Verifiera all plattformsspecifik funktion i lokal eller staging-miljö. Redovisa kvarstående risker och manuella steg efter varje etapp.  
