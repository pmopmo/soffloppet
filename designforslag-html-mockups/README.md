# Soffloppet – designmockups

Tre fristående, responsiva HTML/CSS-prototyper. Öppna filerna direkt i en webbläsare. Ingen byggkedja, inga externa beroenden.

- `A-traditionell.html`: klassisk svensk motionsloppskänsla, marinblått/rött, startnummergrafik.
- `B-modern.html`: stark kontrast, mörk bakgrund, neongul accent, 0 meter som sportaffisch.
- `C-forbund.html`: avsiktligt myndighetsliknande, grön/benvit, officiellt sigill.

## Avsett bruk

Jämför tre kreativa riktningar, välj en och använd den som underlag för designsystemet. Innehållet är illustrativt. Anmälningsknapparna leder endast till loppsektionen. Inga formulär, API:er eller databaskopplingar finns.

## För implementation i Claude Code

1. Behåll den valda HTML-filen som visuell referens; kopiera inte prototypkoden okritiskt till produktion.
2. Flytta färger, typsnitt, spacing, breakpoints och komponentvarianter till dokumenterade design tokens.
3. Implementera riktiga semantiska komponenter: header, navigation, hero, event cards, regler, anmälan, bekräftelse och PDF-startbevis.
4. Koppla anmälan till Cloudflare Workers + D1 enligt Soffloppets tekniska specifikation. Skapa aldrig publik resultatlista av bara farten.
5. Använd riktiga evenemangsdatum först när de är fastställda. Ändra inga påhittade organisationsnamn till påstått verkliga förbund.
6. Kontrollera WCAG 2.2 AA: kontrast, fokusmarkeringar, tangentbordsnavigation, etiketter, minsta klickytor och rörelseinställningar. Prototyperna är inte tillgänglighetscertifierade.
7. Bygg en riktig mobilmeny: i prototyperna döljs navigationslänkar på mobil, men CTA finns kvar.
8. Använd PDF-startbeviset som förlängning av den valda visuella identiteten.
9. Testa minst 390, 768 och 1440 px bredd, inklusive långa svenska rubriker.
10. Förankra slutligt innehåll och klasser i konceptdokumentet.

## Rekommenderat beslut

Välj inte bara efter startsidans utseende. Bedöm även hur väl identiteten fungerar på mobil, i anmälningsformulär och på en utskrivbar A4-PDF.

## Källor

Soffloppets designanalys och tekniska specifikation i projektets Google Drive. Dessa tre mockups är originalförslag, inte kopior av referenswebbplatserna.
