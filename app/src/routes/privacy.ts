import { htmlResponse } from "../http";
import { html } from "../views/html";
import { page } from "../views/layout";

// Spec §5: a simple privacy, retention and deletion policy before public launch.
// OWNER: review this text before launch (who runs the site, contact address).

export function privacyPage(env: Env): Response {
  const days = Number.parseInt(env.RETENTION_DAYS, 10) || 90;
  const contact = env.CONTACT_EMAIL.trim();
  const body = html`<div class="container stack prose">
<h1>Integritet och personuppgifter</h1>
<p class="lead">Kort version: vi sparar så lite som möjligt, bara så länge loppet behöver det, och du kan radera din anmälan själv.</p>

<h2>Vilka uppgifter sparas?</h2>
<p>När du anmäler någon sparar vi deltagarens namn, vald klass och stil, en eventuell hälsning till gåvobeviset, startnumret och när anmälan gjordes. Om du rapporterar målgång sparar vi också att deltagaren har gått i mål och en eventuell sluttid. Det är allt.</p>
<p>Vi frågar inte efter e-post, telefonnummer eller adress. Det finns inga konton, inga cookies, ingen statistik och inga spårare från andra företag.</p>

<h2>Varför?</h2>
<p>För att kunna visa din anmälan och skapa startbevis, nummerlapp, gåvobevis och diplom. Uppgifterna används inte till något annat, säljs inte och visas aldrig i någon offentlig lista.</p>

<h2>Den privata länken</h2>
<p>Efter anmälan får du en privat länk. Den är enda sättet att se anmälan igen. Vi sparar bara ett kontrollvärde av länkens hemliga del, inte själva länken, och vi kan därför inte skicka den till dig igen. Den som har länken kan se anmälan, rapportera målgång och radera anmälan, så dela den bara med den du vill. Gåvobeviset innehåller länken som QR-kod, så att den du ger startplatsen till kommer åt sin anmälan.</p>

<h2>Hur länge?</h2>
<p>Anmälningar raderas automatiskt ${days} dagar efter att loppet har avslutats. Raderade uppgifter finns kvar i databasens återställningshistorik i högst 7 dagar och försvinner sedan helt.</p>

<h2>Radera din anmälan</h2>
<p>Öppna din privata länk och välj <strong>Radera anmälan</strong> längst ned på sidan. Anmälan, namnet och ett eventuellt resultat tas bort direkt.</p>
${
  contact
    ? html`<p>Har du tappat bort länken? Skriv till <a href="mailto:${contact}">${contact}</a> med deltagarens namn, lopp och startnummer så hjälper vi dig.</p>`
    : html`<p>Har du tappat bort länken? Kontaktuppgifter publiceras här före den officiella starten.</p>`
}

<h2>Teknik och leverantör</h2>
<p>Webbplatsen och databasen drivs hos Cloudflare, som behandlar uppgifterna för vår räkning. Din IP-adress används tillfälligt av Cloudflare för att skydda anmälan mot överbelastning och automatiska anrop. Vi sparar den inte. Våra tekniska felloggar innehåller aldrig namn eller privata länkar.</p>

<h2>Dina rättigheter</h2>
<p>Du har rätt att få veta vilka uppgifter vi har om dig, att få dem rättade eller raderade och att klaga till Integritetsskyddsmyndigheten (IMY). Vill du ändra något i en anmälan är det enklast att radera den och anmäla igen.</p>

<p class="hint">Soffloppet och Svenska Soffloppsförbundet är påhittade. Hanteringen av dina uppgifter är det inte.</p>
</div>`;
  return htmlResponse(page({ title: "Integritet och personuppgifter", body }), { cache: "public" });
}
