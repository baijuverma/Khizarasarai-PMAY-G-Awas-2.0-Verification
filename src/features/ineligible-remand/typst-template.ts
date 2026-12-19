/**
 * Pure Typst A4 Portrait vector template reproducing the official Khizarsarai PMAY-G
 * Gram Sabha Review & Approval Record (Ineligible Remand Abhilekh) pixel-for-pixel.
 * Dynamic values are sandboxed via virtual /data.json (zero string interpolation).
 */
export const INELIGIBLE_REMAND_TYPST = `
#let data = json("/data.json")

#set page(
  paper: "a4",
  margin: (left: 11mm, right: 10.5mm, top: 8mm, bottom: 7mm),
)
#set text(font: "Noto Sans Devanagari", size: 9.1pt, fill: black)
#set par(leading: 0.45em, justify: false)

// Fixed-width dotted fill slot so exact spacing & blank areas never shift
#let fillSlot(val, w, ch: ".", sz: 9.2pt, alignText: left, h: 11pt) = context {
  let clean = str(val).trim()
  box(width: w, height: h)[
    #place(bottom + left, dy: 0.4pt)[
      #box(width: 100%, clip: true)[
        #text(size: 8.8pt, tracking: 0.4pt, fill: luma(35))[#repeat(ch)]
      ]
    ]
    #if clean != "" {
      let t = text(weight: "bold", size: sz, fill: black)[#clean]
      let m = measure(t)
      let maxW = w - 4pt
      let finalNode = if m.width > maxW and maxW > 0pt {
        let ratio = calc.max(0.62, maxW / m.width)
        text(weight: "bold", size: sz * ratio, fill: black)[#clean]
      } else {
        t
      }
      let badge = box(fill: white, inset: (x: 1.5pt, y: 0.3pt))[#finalNode]
      if alignText == center {
        place(bottom + center, dy: -1.1pt)[#badge]
      } else {
        place(bottom + left, dx: 2pt, dy: -1.1pt)[#badge]
      }
    }
  ]
}

#let criteriaPoints = (
  "पक्की छत और / या पक्की दीवारों वाले मकान।",
  "दो या दो से अधिक कमरों के मकान।",
  "मोटरयुक्त तिपहिया / चौपहिया वाहन।",
  "मशीनी तिपहिया / चौपहिया कृषि उपकरण इत्यादि।",
  "50,000 रु० अथवा इससे अधिक ऋण सीमा वाले किसान क्रेडिट कार्ड।",
  "वे परिवार, जिनका कोई सदस्य सरकारी कर्मचारी हो।",
  "सरकार के पास पंजीकृत गैर–कृषि उद्यमवाले परिवार।",
  "परिवार का कोई भी सदस्य 15,000 रु० से अधिक प्रति माह कमा रहा हो।",
  "आयकर देने वाले परिवार।",
  "व्यवसाय कर देने वाले परिवार।",
  "परिवार के पास 2.5 एकड़ या इससे अधिक सिंचित भूमि है।",
  "परिवार के पास 5 एकड़ से अधिक असिंचित भूमि है।",
  "किसी अन्य केन्द्रीय / राज्य आवास योजना के तहत आवास का लाभ प्राप्त परिवार।",
  "स्थायी रूप से पलायित परिवार।",
  "परिवार के मुखिया की मृत्यु हो गयी है और कोई वैध उत्तराधिकारी नहीं है।",
  "आवास निर्माण हेतु अनिच्छुक परिवार।",
  "डाटा की दुबारा प्रविष्टी वाले नाम।",
  "परिवार का मुखिया अवयस्क है और माता–पिता जीवित हैं, तो उन्हें अलग से आवास का लाभ देय नहीं होगा।",
)

// ==================== HEADER SECTION ====================
#align(center)[
  #text(size: 17.5pt, fill: black)[कार्यालय, प्रखण्ड विकास पदाधिकारी, खिजरसराय, गया।]
  #v(3pt)
  #text(size: 12pt)[अभिलेख संख्या : #fillSlot(data.abhilekhNo, 96pt, sz: 11pt, h: 12.5pt)]
  #v(3pt)
  #set par(leading: 0.44em)
  #text(size: 10.4pt)[
    #underline(offset: 2.2pt, stroke: 0.65pt + black)[प्रधानमंत्री आवास योजना–ग्रामीण अंतर्गत प्राथमिकता सूची में सम्मिलित अयोग्य परिवारों का ग्राम सभा द्वारा] #linebreak()
    #underline(offset: 2.2pt, stroke: 0.65pt + black)[पुनरावलोकन एवं अनुमोदन से संबंधित अभिलेख]
  ]
]
#v(6pt)

// ==================== MAIN 3-COLUMN TABLE ====================
#table(
  columns: (14.8%, 69.2%, 16.0%),
  stroke: 0.65pt + black,
  inset: (x: 5pt, y: 5pt),
  align: (left + top, left + top, center + top),

  // Row 0: Column Headers
  table.header(
    table.cell(align: center + horizon, inset: (x: 4pt, y: 5.5pt))[#text(size: 10.8pt)[तिथि]],
    table.cell(align: center + horizon, inset: (x: 4pt, y: 5.5pt))[#text(size: 10.8pt)[विवरण]],
    table.cell(align: center + horizon, inset: (x: 4pt, y: 5.5pt))[
      #set par(leading: 0.36em)
      #text(size: 10.3pt)[की गई #linebreak() कार्यवाही]
    ],
  ),

  // Row 1: BDO / Block Level Proceeding
  table.cell(inset: (x: 4.5pt, y: 6pt))[
    #text(size: 9pt)[दिनांक : #fillSlot(data.actionDate, 39pt, sz: 8.4pt)]
  ],
  table.cell(inset: (x: 6pt, y: 6pt))[
    #box(width: 100%)[
      #set par(leading: 0.46em)
      #text(size: 9pt)[
        श्री #fillSlot(data.sahayakName, 136pt, sz: 9pt) ग्रामीण आवास सहायक, ग्राम पंचायत #fillSlot(data.panchayatHindi, 64pt, sz: 9pt) #linebreak()
        के द्वारा श्री #data.supervisorName ग्रामीण आवास पर्यवेक्षक के माध्यम से प्रतिवेदित किया गया है कि #linebreak()
        प्रधानमंत्री आवास योजना ग्रामीण अंतर्गत श्री #fillSlot(data.beneficiaryName, 124pt, sz: 9pt) पिता/पति#if str(data.fatherHusbandName).trim() == "" { fillSlot("", 24pt) } #linebreak()
        #fillSlot(data.fatherHusbandName, 118pt, sz: 9pt) ग्राम #fillSlot(data.village, 70pt, sz: 9pt) टोला #fillSlot(data.tola, 58pt, sz: 9pt) ग्राम पंचायत #linebreak()
        का नाम दिनांक-#fillSlot(data.gramSabhaDate, 102pt, sz: 9pt) को आयोजित ग्राम सभा की कार्यवाही के आधार पर #linebreak()
        प्राथमिकता सूची के क्रम सं०-#fillSlot(data.priorityNo, 80pt, sz: 9pt, alignText: center) पर अंकित है, तथा निबंधन संख्या (Reg ID)#if str(data.benId).trim() == "" { fillSlot("", 24pt) } #linebreak()
        #fillSlot(data.benId, 110pt, sz: 9pt) है, किन्तु उक्त परिवार प्रधानमंत्री आवास योजना–ग्रामीण आवास प्लस 2.0 #linebreak()
        अंतर्गत योग्य परिवारों के लिए निर्धारित/निम्नलिखित मापदण्डों के आधार पर योजना का लाभ पाने #linebreak()
        की पात्रता नहीं रखते हैं।
      ]
    ]
    #v(4pt)
    #pad(left: 22pt, right: 2pt)[
      #set par(leading: 0.40em)
      #for (idx, item) in criteriaPoints.enumerate() {
        block(above: 0pt, below: 3.1pt)[
          #grid(
            columns: (17pt, 1fr),
            gutter: 11pt,
            align: (right + top, left + top),
            [#text(size: 8.9pt)[#(str(idx + 1) + ".")]],
            [#text(size: 8.9pt)[#item]],
          )
        ]
      }
    ]
    #v(3pt)
    #box(width: 100%)[
      #set par(first-line-indent: 54pt, leading: 0.44em)
      #text(size: 8.9pt)[
        अतएव प्राथमिकता सूची से नाम हटाने के लिए अग्रेतर अपेक्षित कार्रवाई की अनुशंसा की जाती है। प्राप्त जाँच प्रतिवेदन की छाया प्रति संलग्न।
      ]
    ]
    #v(36pt)
    #grid(
      columns: (1fr, 1.15fr, 1.25fr),
      gutter: 6pt,
      align: (center + bottom, center + bottom, center + bottom),
      [
        #if data.sahSigPath != "" {
          place(top + center, dy: -26pt)[#image(data.sahSigPath, height: 24pt, fit: "contain")]
        }
        #text(size: 9pt)[ग्रा०आ०सहायक]
      ],
      [
        #if data.supSigPath != "" {
          place(top + center, dy: -26pt)[#image(data.supSigPath, height: 24pt, fit: "contain")]
        }
        #set par(leading: 0.40em)
        #text(size: 9pt)[ग्रामीण आवास पर्यवेक्षक #linebreak() खिजरसराय।]
      ],
      [
        #if data.bdoSigPath != "" {
          place(top + center, dy: -26pt)[#image(data.bdoSigPath, height: 24pt, fit: "contain")]
        }
        #set par(leading: 0.40em)
        #text(size: 9pt)[प्रखण्ड विकास पदाधिकारी, #linebreak() खिजरसराय।]
      ],
    )
    #v(4pt)
  ],
  table.cell(inset: (x: 4pt, y: 10pt))[
    #v(10pt)
    #set par(leading: 0.44em)
    #text(size: 9pt)[
      अभिलेख उप #linebreak()
      विकास आयुक्त, #linebreak()
      गया को #linebreak()
      अग्रसारित की #linebreak()
      गई।
    ]
    #v(246pt)
    #box(width: 100%)[
      #if data.bdoSigPath != "" {
        place(top + center, dy: -26pt)[#image(data.bdoSigPath, height: 24pt, fit: "contain")]
      }
      #set par(leading: 0.40em)
      #text(size: 9pt)[प्र० वि०पदा०, #linebreak() खिजरसराय।]
    ]
  ],

  // Row 2: DDC / District Approval & Return
  table.cell(inset: (x: 4.5pt, y: 6pt))[
    #set par(leading: 0.44em)
    #text(size: 9pt)[
      दिनांक : #linebreak()
      #fillSlot(data.ddcDate, 62pt, sz: 8.5pt)
    ]
  ],
  table.cell(inset: (x: 6pt, y: 6pt))[
    #box(width: 100%)[
      #set par(leading: 0.48em)
      #text(size: 9pt)[
        प्रखण्ड विकास पदाधिकारी, खिजरसराय से दिनांक #fillSlot(data.forwardDate, 62pt, sz: 8.9pt) को श्री#if str(data.beneficiaryName).trim() == "" { fillSlot("", 22pt) } #linebreak()
        #fillSlot(data.beneficiaryName, 174pt, sz: 9pt) पिता/पति #fillSlot(data.fatherHusbandName, 126pt, sz: 9pt)#if str(data.fatherHusbandName).trim() != "" { "," } #linebreak()
        #if str(data.fatherHusbandName).trim() == "" { [#fillSlot("", 24pt), ] }ग्राम–#fillSlot(data.village, 78pt, sz: 9pt), टोला #fillSlot(data.tola, 70pt, sz: 9pt) ग्राम #linebreak()
        पंचायत #fillSlot(data.panchayatHindi, 72pt, sz: 9pt) का नाम दिनांक #fillSlot(data.gramSabhaDate, 70pt, sz: 8.9pt) को आयोजित ग्राम सभा की कार्यवाही #linebreak()
        के आधार पर प्रधानमंत्री आवास योजना – ग्रामीण की प्राथमिकता सूची क्रम सं०–#fillSlot(data.priorityNo, 54pt, sz: 9pt, alignText: center) #linebreak()
        से हटाने की अनुशंसा के साथ अभिलेख प्राप्त है।
      ]
    ]
    #v(11pt)
    #box(width: 100%)[
      #set par(first-line-indent: 28pt, leading: 0.46em)
      #text(size: 9pt)[
        अधोहस्ताक्षरी द्वारा समीक्षोपरान्त उक्त परिवार का नाम प्रधानमंत्री आवास योजना – ग्रामीण के आवास प्लस 2.0 की प्राथमिकता सूची से हटाने की स्वीकृति दी जाती है।
      ]
    ]
    #v(38pt)
    #align(right)[
      #pad(right: 46pt)[
        #box(width: 98pt)[
          #if data.ddcSigPath != "" {
            place(top + center, dy: -26pt)[#image(data.ddcSigPath, height: 24pt, fit: "contain")]
          }
          #align(center)[
            #set par(leading: 0.42em)
            #text(size: 9.1pt)[उप विकास आयुक्त, #linebreak() गया।]
          ]
        ]
      ]
    ]
    #v(4pt)
  ],
  table.cell(inset: (x: 4pt, y: 8pt))[
    #v(6pt)
    #set par(leading: 0.42em)
    #text(size: 9pt)[
      अभिलेख प्रखण्ड #linebreak()
      विकास #linebreak()
      पदाधिकारी #linebreak()
      खिजरसराय को #linebreak()
      अग्रेतर कार्रवाई #linebreak()
      हेतु वापस की #linebreak()
      गई।
    ]
    #v(84pt)
    #box(width: 100%)[
      #if data.ddcSigPath != "" {
        place(top + center, dy: -26pt)[#image(data.ddcSigPath, height: 24pt, fit: "contain")]
      }
      #set par(leading: 0.40em)
      #text(size: 9pt)[उप विकास #linebreak() आयुक्त,गया।]
    ]
  ],
)

// ==================== BOTTOM FOOTER NOTE ====================
#v(4pt)
#set par(leading: 0.42em)
#text(size: 8.9pt)[
  नोट :– ग्राम सभा की कार्यवाही के आधार पर प्रखण्ड विकास पदाधिकारी द्वारा अयोग्य परिवार का नाम हटाने संबंधी प्रस्ताव के आलोक में उप विकास आयुक्त के अनुमोदन के पश्चात अयोग्य परिवार का नाम प्रधानमंत्री आवास योजना– ग्रामीण की स्थायी प्रतीक्षा सूची से हटाया जायेगा।
]
`;
