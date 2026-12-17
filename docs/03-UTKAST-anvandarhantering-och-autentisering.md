Soffloppet – Användarhantering och autentisering  
UTKAST / beslutsunderlag – 2026-11-19  
Status: Förslag, inte fastställd implementation.

1\. Syfte och omfattning  
Soffloppet är en publik humorwebbplats, en parodi på ”Årets julklapp”. Förväntad omfattning om projektet får spridning: några tusen användare och cirka fyra evenemang per år. Ingen intäktsmodell. Prioritera låga eller inga löpande kostnader, liten driftbörda och enkel användarupplevelse.

2\. Behörighetsmodell  
Utan inloggning: se evenemang, resultat, deltagarnamn och eventuellt offentliga profilsidor.  
Med inloggning: registrera sig till evenemang, avregistrera sig, ändra visningsnamn, hantera inloggningsuppgifter och radera konto.  
En användare får registreras högst en gång per evenemang. Många-till-många mellan användare och evenemang.

3\. Identitet – preliminär rekommendation  
Passkeys/WebAuthn som huvudspår: ingen e-postadress eller lösenord behövs, ingen e-postkostnad och ingen extern identitetsleverantör. Servern lagrar credential-ID, publik nyckel och relevant WebAuthn-metadata; aldrig privat nyckel. Använd en etablerad WebAuthn-serverimplementation, verifiera origin och RP ID samt använd säkra sessionscookies (HttpOnly, Secure, SameSite).  
Stöd flera passkeys per konto. Bestäm återställningsstrategi före lansering: utan kvarvarande passkey eller alternativ metod kan ett konto bli oåterställbart. Engångsåterställningskoder kan vara ett alternativ; lagra endast verifieringshash.  
Alternativ: Google/Microsoft OIDC. Kan sänka registreringströskeln, men innebär externa beroenden och leverantörskonfiguration. Använd provider \+ subject som identitet, inte e-post. OAuth/OIDC garanterar inte ett unikt konto per fysisk person.  
Ingen e-postadress behövs för nuvarande funktionalitet. Tidigare idé om hashad e-post och magic links är därför inte förstahandsval.

4\. Datamodell – förslag (SQLite)  
users: id (opaque UUID eller slumpmässigt ID), display\_name, created\_at  
credentials: id, user\_id, credential\_id (UNIQUE), public\_key, sign\_count, metadata  
events: id, name, date, type  
registrations: user\_id, event\_id, created\_at; PRIMARY KEY (user\_id, event\_id); FOREIGN KEY till users och events  
Komplettera med sessionshantering och vid behov recovery credentials. Definiera ON DELETE CASCADE för registreringar/credentials när konto tas bort.  
En array med event-ID:n direkt i users är tekniskt möjlig, men en separat registrations-tabell ger unikhetsgaranti, referensintegritet och enklare frågor om deltagare/resultat. SQLite räcker gott för förväntad belastning.  
Avgör om registrering ska avse anmälan, faktiskt deltagande eller båda – det är inte specificerat än.

5\. Offentliga namn och moderering  
Användaren väljer valfritt offentligt visningsnamn; pseudonymer är tillåtna. Offentligt namn och eventdeltagande är centrala funktioner (”Titta, jag gjorde det\!”).  
Föreslagen maxlängd: 30–40 tecken. Normalisera Unicode med omsorg, begränsa kontrolltecken, rendera som text (aldrig rå HTML) och skydda mot XSS.  
Inför ett litet filter mot tydligt rasistiska/grovt olämpliga uttryck, men undvik aggressiva delsträngsmatchningar som blockerar legitima namn. Komplettera med ”Anmäl namn” och enkel adminfunktion för att dölja/ersätta ett namn (t.ex. ”Anonym deltagare”). Definiera modereringspolicy och hantering av missbruk/upprepade namnbyten.  
OAuth löser inte namnmoderering: namn från identitetsleverantörer är inte garanterat lämpliga.

6\. Integritet och GDPR  
GDPR gäller även utan e-postadress: visningsnamn, identifierbara konton, WebAuthn-uppgifter, deltagande och vissa IP-loggar kan vara personuppgifter.  
Visa tydligt före registrering att visningsnamn och deltagande publiceras för alla, även utan inloggning. Användaren ska kunna ändra namn, ta bort deltagande och radera konto. Definiera gallring, loggretention, integritetstext och giltig rättslig grund; aktivt deltagande är inte automatiskt GDPR-samtycke. Offentlig publicering behöver uttryckligen ingå i bedömningen.  
Undvik onödiga uppgifter och tredjepartsspårning. Nödvändiga sessionscookies kräver normalt inte samtycke, men ska beskrivas. Kontrollera också backupretention och raderingsrutiner.  
Offentliga namn kan indexeras, kopieras eller arkiveras externt även efter att de tagits bort från webbplatsen; informera om detta.

7\. Drift och missbruksskydd  
Rate limiting på registrering, inloggningsförsök, namnbyten och anmälningar. Skydda muterande endpoints mot CSRF enligt vald sessionsmodell. Använd parametriserade SQL-frågor, säker sessionsrotation och begränsad loggning. Säkerhetskopiera SQLite och testa återställning.  
Offentliga resultatsidor kan cachas. Separera publik läsning från autentiserade ändringar.

8\. Öppna beslut för implementation  
\- Passkeys ensamt eller passkeys \+ OIDC som reserv?  
\- Kontoåterställning utan e-post: flera passkeys, recovery codes eller ingen återställning?  
\- Ska varje användare ha en delbar offentlig profilsida?  
\- Är registrering en anmälan eller bekräftelse på utfört deltagande?  
\- Ska användare kunna avregistrera sig efter att resultat publicerats?  
\- Hur ska olämpliga namn anmälas och hanteras?  
\- Exakt retention för konton, loggar, sessioner och säkerhetskopior?  
\- Kan användare skapa flera konton? Varken passkeys eller OAuth garanterar en person per konto.

9\. Implementationsprincip  
Börja med liten, testbar modell och minimalt antal beroenden. Dokumentet är ett arkitekturutkast för mänsklig granskning och vidare LLM-arbete, inte en färdig kravspecifikation. Bekräfta öppna beslut innan kod genereras.  
