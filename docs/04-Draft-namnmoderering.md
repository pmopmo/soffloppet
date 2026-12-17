Namnmoderering – Soffloppet  
Utkast, 2026-11-19

Syfte  
Skydda ett publikt display name-fält mot rasism, hot, grova personangrepp och annat uppenbart olämpligt innehåll, utan att stoppa oskyldiga namn, skämt eller milda svordomar. Förväntad volym: färre än 1 000 namn per dag. Manuell granskning är möjlig men ska minimeras.

Beslutsmodell  
ALLOW – publicera direkt.  
REVIEW – håll opublicerat i väntan på manuell granskning.  
REJECT – avvisa och be om nytt namn.

Föreslagen pipeline  
1\. Validera längd (förslag 3–50 tecken), tillåtna tecken och tomma värden. Avvisa kontrolltecken och osynliga styrtecken; normalisera Unicode. Behåll originalvärdet för visning, och använd en separat normaliserad representation för matchning.  
2\. Matcha en liten högprecisionsblocklista och kända maskeringar. Undvik godtycklig delsträngsmatchning och aggressiv fuzzy matching.  
3\. Klassificera resterande namn via modereringsmotor. Initial kandidat: OpenAI Moderation API. Mappa kategorier/poäng till ALLOW, REVIEW eller REJECT med egna trösklar som testas på svenska namn.  
4\. Låt användare rapportera publicerade namn. Begränsa antal registreringar och namnändringar.  
5\. Rendera alltid användarnamn som escaped text, aldrig som HTML. Moderering är inte XSS-skydd.

Alternativ att utvärdera  
Extern: OpenAI Moderation API (kontrollera aktuella kostnads- och användningsvillkor). Google Perspective API är inte ett lämpligt långsiktigt nyval eftersom avveckling aviserats.  
Lokal: egen blocklista \+ Unicode-normalisering (lägst driftkostnad), Detoxify (svenskt språkstöd behöver verifieras), eller lokal flerspråkig LLM via Ollama (högre resurs- och driftbehov).  
Gör motorn utbytbar bakom moderate(displayName) \-\> ALLOW \| REVIEW \| REJECT, gärna med reason, rule/model version och poäng för felsökning.

Öppna datakällor att utvärdera  
LDNOOBW V2 – https\://github.com/LDNOOBWV2/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words\_V2 – flerspråkiga listor inklusive svenska; kontrollera licens och kvalitet före användning.  
LDNOOBW original – https\://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words – kontrollera attribueringskrav.  
Svenska namn efter födelseland – https\://snd.se/sv/catalogue/dataset/2021-272-1 – använd som testdata för falska positiva; kontrollera åtkomst och villkor.  
Ingen rå ordlista ska automatiskt definiera BLOCK. Granska orden och fördela dem på BLOCK, REVIEW och tillåtna testfall.

Föreslagen struktur  
moderation/sources/ – importerade källdataset med licens- och versionsinformation  
moderation/rules/block.txt  
moderation/rules/review.txt  
moderation/rules/allow.txt  
moderation/tests/display-names.csv – name,expected,comment

Test och kvalitet  
Skapa 100–200 svenska och engelska testnamn: vanliga personnamn, sammansättningar, humor, mild vulgaritet, uppenbart hat, hot, obfuskering och Unicode-varianter. Mät falska avvisningar, missade övertramp och andel REVIEW. Prioritera få falska positiva och låg granskningsvolym. Logga minimalt och definiera gallring för namn och modereringsbeslut.

Öppna beslut  
\- Exakt policy för svordomar, sexuella anspelningar, politiska namn och imitation av riktiga personer.  
\- Ska REVIEW-namn ersättas av ett tillfälligt neutralt namn eller vara helt opublicerade?  
\- Hur länge sparas avvisade namn och rapporter?  
\- Ska moderering köras vid varje namnändring, och ska tidigare godkända namn återanvändas?  
\- Verifiera licenser, tillgänglighet och språkprestanda innan implementation.  
