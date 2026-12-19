/**
 * Pure Typst A4 Portrait vector template reproducing the official Khizarsarai PMAY-G
 * Gram Sabha Review & Approval Record (Ineligible Remand Abhilekh) pixel-for-pixel.
 * Filled fields render cleanly inline with ZERO trailing dots; unfilled fields keep
 * exact dotted blank slots matching the reference image.
 */
export const INELIGIBLE_REMAND_TYPST = `
#let data = json("/data.json")

#set page(
  paper: "a4",
  margin: (left: 11mm, right: 10.5mm, top: 8mm, bottom: 7mm),
)
#set text(font: "Noto Sans Devanagari", size: 9.1pt, fill: black)
#set par(leading: 0.45em, justify: false)

// Dotted line placeholder for unfilled slots only
#let dots(w, h: 10pt) = box(width: w, height: h)[
  #place(bottom + left, dy: 0.4pt)[
    #box(width: 100%, clip: true)[
      #text(size: 8.8pt, tracking: 0.4pt, fill: luma(35))[#repeat(".")]
    ]
  ]
]

// Renders clean bold inline value when filled (NO dots), or exact dotted slot when empty
#let slotOrDots(val, w, sz: 9.1pt, h: 10pt) = {
  let clean = str(val).trim()
  if clean != "" {
    text(weight: "bold", size: sz, fill: black)[#clean]
  } else {
    dots(w, h: h)
  }
}

// Pure vector ticked checkbox (zero Unicode dingbat font dependency)
#let tickBox(checked: false) = box(
  width: 8.5pt,
  height: 8.5pt,
  stroke: if checked { 0.85pt + black } else { 0.55pt + luma(130) },
  fill: if checked { luma(232) } else { none },
  radius: 1.2pt,
  baseline: 1.4pt,
)[
  #if checked {
    place(top + left)[#line(start: (1.6pt, 4.4pt), end: (3.4pt, 6.5pt), stroke: (paint: black, thickness: 1.25pt, cap: "round"))]
    place(top + left)[#line(start: (3.4pt, 6.5pt), end: (7.0pt, 2.0pt), stroke: (paint: black, thickness: 1.25pt, cap: "round"))]
  }
]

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

#let hasFilledCore = (
  str(data.sahayakName).trim() != "" or
  str(data.panchayatHindi).trim() != "" or
  str(data.beneficiaryName).trim() != "" or
  str(data.fatherHusbandName).trim() != "" or
  str(data.village).trim() != "" or
  str(data.priorityNo).trim() != "" or
  str(data.benId).trim() != ""
)

#let row1Intro = if hasFilledCore [
  #set par(leading: 0.46em, justify: true)
  #text(size: 9pt)[
    श्री #slotOrDots(data.sahayakName, 136pt) ग्रामीण आवास सहायक, ग्राम पंचायत #slotOrDots(data.panchayatHindi, 64pt)
    के द्वारा श्री #data.supervisorName ग्रामीण आवास पर्यवेक्षक के माध्यम से प्रतिवेदित किया गया है कि
    प्रधानमंत्री आवास योजना ग्रामीण अंतर्गत श्री #slotOrDots(data.beneficiaryName, 124pt) #box[पिता/पति] #slotOrDots(data.fatherHusbandName, 118pt),
    ग्राम #slotOrDots(data.village, 70pt) टोला #slotOrDots(data.tola, 48pt) ग्राम पंचायत
    का नाम दिनांक-#slotOrDots(data.gramSabhaDate, 84pt) को आयोजित ग्राम सभा की कार्यवाही के आधार पर
    प्राथमिकता सूची के क्रम सं०-#slotOrDots(data.priorityNo, 68pt) पर अंकित है, तथा निबंधन संख्या (Reg ID)
    #slotOrDots(data.benId, 96pt) है, किन्तु उक्त परिवार प्रधानमंत्री आवास योजना–ग्रामीण आवास प्लस 2.0
    अंतर्गत योग्य परिवारों के लिए निर्धारित/निम्नलिखित मापदण्डों के आधार पर योजना का लाभ पाने
    की पात्रता नहीं रखते हैं।
  ]
] else [
  #set par(leading: 0.46em)
  #text(size: 9pt)[
    श्री #dots(136pt) ग्रामीण आवास सहायक, ग्राम पंचायत #dots(64pt) #linebreak()
    के द्वारा श्री #data.supervisorName ग्रामीण आवास पर्यवेक्षक के माध्यम से प्रतिवेदित किया गया है कि #linebreak()
    प्रधानमंत्री आवास योजना ग्रामीण अंतर्गत श्री #dots(124pt) पिता/पति#dots(24pt) #linebreak()
    #dots(118pt) ग्राम #dots(70pt) टोला #dots(58pt) ग्राम पंचायत #linebreak()
    का नाम दिनांक-#dots(102pt) को आयोजित ग्राम सभा की कार्यवाही के आधार पर #linebreak()
    प्राथमिकता सूची के क्रम सं०-#dots(80pt) पर अंकित है, तथा निबंधन संख्या (Reg ID)#dots(24pt) #linebreak()
    #dots(110pt) है, किन्तु उक्त परिवार प्रधानमंत्री आवास योजना–ग्रामीण आवास प्लस 2.0 #linebreak()
    अंतर्गत योग्य परिवारों के लिए निर्धारित/निम्नलिखित मापदण्डों के आधार पर योजना का लाभ पाने #linebreak()
    की पात्रता नहीं रखते हैं।
  ]
]

#let showReason = data.showReason == true
#let reasonText = str(data.ineligibleReason).trim()
#let hasReasonLine = showReason and reasonText != ""

#let row1Col2Body = [
  #box(width: 100%)[#row1Intro]
  #v(4pt)
  #if showReason [
    #pad(left: 10pt, right: 2pt)[
      #set par(leading: 0.39em)
      #for (idx, item) in criteriaPoints.enumerate() {
        let criterionNo = idx + 1
        let isTicked = criterionNo in data.matchedCriteria
        block(above: 0pt, below: if hasReasonLine { 2.3pt } else { 2.8pt })[
          #if isTicked [
            #box(
              width: 100%,
              fill: luma(240),
              inset: (x: 3pt, y: 1.4pt),
              radius: 1.5pt,
            )[
              #grid(
                columns: (10pt, 16pt, 1fr),
                column-gutter: 5pt,
                align: (center + top, right + top, left + top),
                [#tickBox(checked: true)],
                [#text(size: 8.9pt, weight: "bold")[#(str(criterionNo) + ".")]],
                [#text(size: 8.9pt, weight: "bold")[#item]],
              )
            ]
          ] else [
            #box(width: 100%, inset: (x: 3pt, y: 0.2pt))[
              #grid(
                columns: (10pt, 16pt, 1fr),
                column-gutter: 5pt,
                align: (center + top, right + top, left + top),
                [#tickBox(checked: false)],
                [#text(size: 8.9pt)[#(str(criterionNo) + ".")]],
                [#text(size: 8.9pt)[#item]],
              )
            ]
          ]
        ]
      }
    ]
    #if hasReasonLine [
      #v(2pt)
      #box(
        width: 100%,
        fill: luma(245),
        stroke: 0.6pt + luma(110),
        inset: (x: 6pt, y: 3.2pt),
        radius: 2pt,
      )[
        #set par(leading: 0.40em, justify: false)
        #text(size: 8.7pt)[
          #text(weight: "bold")[अयोग्यता का कारण :] #text(weight: "bold", fill: black)[#reasonText]
        ]
      ]
    ]
  ] else [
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
  ]
  #v(3pt)
  #box(width: 100%)[
    #set par(first-line-indent: 54pt, leading: 0.44em, justify: true)
    #text(size: 8.9pt)[
      अतएव प्राथमिकता सूची से नाम हटाने के लिए अग्रेतर अपेक्षित कार्रवाई की अनुशंसा की जाती है। प्राप्त जाँच प्रतिवेदन की छाया प्रति संलग्न।
    ]
  ]
  #v(if hasReasonLine { 30pt } else { 38pt })
  #grid(
    columns: (1fr, 1.15fr, 1.25fr),
    gutter: 6pt,
    align: (center + bottom, center + bottom, center + bottom),
    [
      #if data.sahSigPath != "" {
        place(top + center, dy: -27pt)[#image(data.sahSigPath, height: 23pt, fit: "contain")]
      }
      #text(size: 9pt)[ग्रा०आ०सहायक]
    ],
    [
      #if data.supSigPath != "" {
        place(top + center, dy: -27pt)[#image(data.supSigPath, height: 23pt, fit: "contain")]
      }
      #set par(leading: 0.40em)
      #text(size: 9pt)[ग्रामीण आवास पर्यवेक्षक #linebreak() खिजरसराय।]
    ],
    [
      #if data.bdoSigPath != "" {
        place(top + center, dy: -27pt)[#image(data.bdoSigPath, height: 23pt, fit: "contain")]
      }
      #set par(leading: 0.40em)
      #text(size: 9pt)[प्रखण्ड विकास पदाधिकारी, #linebreak() खिजरसराय।]
    ],
  )
  #v(4pt)
]

#let row2Intro = if hasFilledCore [
  #set par(leading: 0.48em, justify: true)
  #text(size: 9pt)[
    प्रखण्ड विकास पदाधिकारी, खिजरसराय से दिनांक #slotOrDots(data.forwardDate, 62pt, sz: 8.9pt) को
    श्री #slotOrDots(data.beneficiaryName, 140pt) #box[पिता/पति] #slotOrDots(data.fatherHusbandName, 120pt),
    ग्राम– #slotOrDots(data.village, 76pt), टोला #slotOrDots(data.tola, 54pt) ग्राम
    पंचायत #slotOrDots(data.panchayatHindi, 72pt) का नाम दिनांक #slotOrDots(data.gramSabhaDate, 66pt, sz: 8.9pt) को आयोजित ग्राम सभा की कार्यवाही
    के आधार पर प्रधानमंत्री आवास योजना – ग्रामीण की प्राथमिकता सूची क्रम सं०–#slotOrDots(data.priorityNo, 50pt)
    से हटाने की अनुशंसा के साथ अभिलेख प्राप्त है।
  ]
] else [
  #set par(leading: 0.48em)
  #text(size: 9pt)[
    प्रखण्ड विकास पदाधिकारी, खिजरसराय से दिनांक #dots(62pt) को श्री#dots(22pt) #linebreak()
    #dots(174pt) पिता/पति #dots(128pt) #linebreak()
    #dots(24pt), ग्राम–#dots(76pt), टोला #dots(70pt) ग्राम #linebreak()
    पंचायत #dots(72pt) का नाम दिनांक #dots(70pt) को आयोजित ग्राम सभा की कार्यवाही #linebreak()
    के आधार पर प्रधानमंत्री आवास योजना – ग्रामीण की प्राथमिकता सूची क्रम सं०–#dots(54pt) #linebreak()
    से हटाने की अनुशंसा के साथ अभिलेख प्राप्त है।
  ]
]

#let row2Col2Body = [
  #box(width: 100%)[#row2Intro]
  #v(11pt)
  #box(width: 100%)[
    #set par(first-line-indent: 28pt, leading: 0.46em, justify: true)
    #text(size: 9pt)[
      अधोहस्ताक्षरी द्वारा समीक्षोपरान्त उक्त परिवार का नाम प्रधानमंत्री आवास योजना – ग्रामीण के आवास प्लस 2.0 की प्राथमिकता सूची से हटाने की स्वीकृति दी जाती है।
    ]
  ]
  #v(38pt)
  #align(right)[
    #pad(right: 46pt)[
      #box(width: 98pt)[
        #if data.ddcSigPath != "" {
          place(top + center, dy: -27pt)[#image(data.ddcSigPath, height: 23pt, fit: "contain")]
        }
        #align(center)[
          #set par(leading: 0.42em)
          #text(size: 9.1pt)[उप विकास आयुक्त, #linebreak() गया।]
        ]
      ]
    ]
  ]
  #v(4pt)
]

// ==================== HEADER SECTION ====================
#align(center)[
  #text(size: 17.5pt, fill: black)[कार्यालय, प्रखण्ड विकास पदाधिकारी, खिजरसराय, गया।]
  #v(3pt)
  #text(size: 12pt)[अभिलेख संख्या : #slotOrDots(data.abhilekhNo, 96pt, sz: 11pt, h: 12pt)]
  #v(3pt)
  #set par(leading: 0.44em)
  #text(size: 10.4pt)[
    #underline(offset: 2.2pt, stroke: 0.65pt + black)[प्रधानमंत्री आवास योजना–ग्रामीण अंतर्गत प्राथमिकता सूची में सम्मिलित अयोग्य परिवारों का ग्राम सभा द्वारा] #linebreak()
    #underline(offset: 2.2pt, stroke: 0.65pt + black)[पुनरावलोकन एवं अनुमोदन से संबंधित अभिलेख]
  ]
]
#v(6pt)

// ==================== MAIN 3-COLUMN TABLE ====================
// Col 2 inner width = (210mm - 21.5mm) * 0.692 - 12pt ~= 357pt
#context {
  let row1H = measure(block(width: 356pt)[#row1Col2Body]).height
  let row2H = measure(block(width: 356pt)[#row2Col2Body]).height

  table(
    columns: (15.6%, 68.4%, 16.0%),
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
      #text(size: 8.6pt)[दिनांक : #slotOrDots(data.actionDate, 39pt, sz: 8.2pt)]
    ],
    table.cell(inset: (x: 6pt, y: 6pt))[#row1Col2Body],
    table.cell(inset: (x: 4pt, y: 6pt))[
      #box(width: 100%, height: row1H)[
        #place(top + center, dy: 10pt)[
          #set par(leading: 0.44em)
          #text(size: 9pt)[
            अभिलेख उप #linebreak()
            विकास आयुक्त, #linebreak()
            गया को #linebreak()
            अग्रसारित की #linebreak()
            गई।
          ]
        ]
        #place(bottom + center, dy: -40pt)[
          #box(width: 100%)[
            #if data.bdoSigPath != "" {
              place(top + center, dy: -27pt)[#image(data.bdoSigPath, height: 23pt, fit: "contain")]
            }
            #set par(leading: 0.40em)
            #text(size: 9pt)[प्र० वि०पदा०, #linebreak() खिजरसराय।]
          ]
        ]
      ]
    ],

    // Row 2: DDC / District Approval & Return
    table.cell(inset: (x: 4.5pt, y: 6pt))[
      #set par(leading: 0.44em)
      #text(size: 9pt)[
        दिनांक : #linebreak()
        #slotOrDots(data.ddcDate, 62pt, sz: 8.5pt)
      ]
    ],
    table.cell(inset: (x: 6pt, y: 6pt))[#row2Col2Body],
    table.cell(inset: (x: 4pt, y: 6pt))[
      #box(width: 100%, height: row2H)[
        #place(top + center, dy: 8pt)[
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
        ]
        #place(bottom + center, dy: -6pt)[
          #box(width: 100%)[
            #if data.ddcSigPath != "" {
              place(top + center, dy: -27pt)[#image(data.ddcSigPath, height: 23pt, fit: "contain")]
            }
            #set par(leading: 0.40em)
            #text(size: 9pt)[उप विकास #linebreak() आयुक्त,गया।]
          ]
        ]
      ]
    ],
  )
}

// ==================== BOTTOM FOOTER NOTE ====================
#v(4pt)
#set par(leading: 0.42em, justify: true)
#text(size: 8.9pt)[
  नोट :– ग्राम सभा की कार्यवाही के आधार पर प्रखण्ड विकास पदाधिकारी द्वारा अयोग्य परिवार का नाम हटाने संबंधी प्रस्ताव के आलोक में उप विकास आयुक्त के अनुमोदन के पश्चात अयोग्य परिवार का नाम प्रधानमंत्री आवास योजना– ग्रामीण की स्थायी प्रतीक्षा सूची से हटाया जायेगा।
]
`;
