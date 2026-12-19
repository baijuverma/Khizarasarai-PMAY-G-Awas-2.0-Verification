/**
 * Pure Typst template matching the 3 official A4 reference form images pixel-for-pixel.
 * NOTE: Always use explicit #linebreak() instead of bare Typst `\` inside JS template literals.
 * All dynamic beneficiary data is safely sandboxed via virtual /data.json (zero string interpolation).
 */
export const REGISTRATION_FORM_TYPST = `
#let data = json("/data.json")

#set page(
  paper: "a4",
  margin: (left: 15mm, right: 14mm, top: 10mm, bottom: 10mm),
)
#set text(font: "Noto Sans Devanagari", size: 9pt, fill: black)
#set par(leading: 0.50em, justify: false)

// Official PMAY-G logo + bilingual caption matching top-left of all 3 forms
#let pmaygLogo() = box(width: 78pt)[
  #align(center)[#image("/pmayg_icon.svg", width: 46pt)]
  #v(-3pt)
  #set par(leading: 0.28em)
  #align(left)[
    #text(weight: "bold", size: 5.4pt, fill: rgb("#1e2c35"))[प्रधान मंत्री] #linebreak()
    #text(weight: "bold", size: 5.4pt, fill: rgb("#1e2c35"))[आवास योजना-ग्रामीण] #linebreak()
    #text(weight: "bold", size: 4.3pt, fill: rgb("#c86d31"))[Pradhan Mantri Awaas Yojana-Gramin]
  ]
]

// Inline filled text with zero extra dots; renders dotted/dashed pen line ONLY when empty
#let fillSlot(val, w, ch: ".", sz: 10pt, maxW: none) = context {
  let clean = str(val).trim()
  if clean != "" {
    let limit = if maxW == none { w } else { maxW }
    let t = text(weight: "bold", size: sz, fill: black)[#clean]
    let m = measure(t)
    let finalNode = if limit > 0pt and m.width > limit {
      let ratio = calc.max(0.70, limit / m.width)
      text(weight: "bold", size: sz * ratio, fill: black)[#clean]
    } else {
      t
    }
    [#h(3.5pt)#finalNode]
  } else {
    box(width: w, height: 10.5pt)[
      #place(bottom + left, dy: 0.2pt)[
        #box(width: 100%, clip: true)[
          #text(size: 8.2pt, tracking: 0.45pt, fill: luma(45))[#repeat(ch)]
        ]
      ]
    ]
  }
}

// ============================================================================
// PAGE 1: REGISTRATION FORM (A4 PORTRAIT — EXACT 1-PAGE FIT)
// ============================================================================
#grid(
  columns: (78pt, 1fr),
  gutter: 6pt,
  align: (left + top, center + top),
  [#pmaygLogo()],
  [
    #v(1pt)
    #text(size: 16pt, weight: "bold", fill: black)[
      #underline(offset: 2.8pt, stroke: 1.05pt + black)[कार्यालय, प्रखण्ड विकास पदाधिकारी, खिजरसराय, गया।]
    ]
    #v(5pt)
    #text(size: 9.8pt, fill: black)[
      प्रधानमंत्री आवास योजना - ग्रामीण (Awas + 2.0) 2024 Registration Form
    ]
    #v(2.5pt)
    #text(size: 9.5pt, fill: black)[
      ग्राम सभा के द्वारा पारित योग्य लाभार्थियों का आवास +2.0 योजना का निबंधन फार्म
    ]
  ],
)
#v(2pt)
#align(center)[
  #text(size: 8.9pt)[
    पंचायत #fillSlot(data.panchayatDisplay, 112pt, sz: 9.6pt, maxW: 135pt)
    #h(10pt)
    ग्राम #fillSlot(data.village, 86pt, sz: 9.6pt, maxW: 105pt)
    #h(10pt)
    वार्ड नं0 #fillSlot(data.wardNo, 34pt, sz: 9.6pt)
    #h(10pt)
    #text(weight: "bold")[Session] #fillSlot(data.session, 54pt, sz: 9.8pt)
  ]
]
#v(3pt)

#grid(
  columns: (1.5fr, 1fr, 1fr),
  gutter: 10pt,
  align: left + horizon,
  [#text(size: 9.1pt)[Awaas+ ID #fillSlot(data.benId, 115pt, sz: 10.2pt)]],
  [#text(size: 9.1pt)[Priority No. #fillSlot(data.priorityNo, 76pt, sz: 10.2pt)]],
  [#text(size: 9.1pt)[कोटि #fillSlot(data.category, 86pt, sz: 10pt)]],
)
#v(2.5pt)

#grid(
  columns: (1fr, 70pt),
  gutter: 10pt,
  align: (left + top, right + top),
  [
    #v(2pt)
    #text(size: 9pt)[Beneficiary Name #fillSlot(data.beneficiaryName, 256pt, sz: 10.4pt)]
    #v(5pt)
    #text(size: 9pt)[House Hold Name: #fillSlot(data.householdName, 250pt, sz: 10.4pt)]
    #v(5pt)
    #text(size: 9pt)[Father/Husband Name: #fillSlot(data.fatherHusbandName, 272pt, sz: 10.4pt)]
  ],
  [
    #rect(
      width: 70pt,
      height: 62pt,
      stroke: 0.8pt + black,
      align(center + horizon)[#text(size: 9pt)[Photo]],
    )
  ],
)
#v(2pt)

#text(size: 8.8pt)[
  Gender #fillSlot("", 92pt)
  #h(16pt)
  Aadhar No. #fillSlot(data.aadhaarNo, 240pt, sz: 10.2pt)
]
#v(2.5pt)

#text(size: 8.8pt)[
  Job Card No. #fillSlot(data.jobCardNo, 274pt, sz: 10.2pt)
]
#v(2.5pt)

#text(size: 8.8pt)[
  Person With Disability:-Yes/No #fillSlot("", 74pt)
  If yes #fillSlot("", 54pt)
  \%PH Types #fillSlot("", 148pt)
]
#v(2.5pt)

#text(size: 8.8pt)[
  Mobile No:- #fillSlot(data.mobileNo, 96pt, sz: 10pt)
  #h(14pt)
  Owner Types #fillSlot("", 102pt)
  #h(10pt)
  Mention Relation #fillSlot("", 114pt)
]
#v(1.5pt)

#text(size: 8.6pt)[
  Whether any member suffering from:- Leprosy #fillSlot("", 62pt, ch: "-")
  Cancer #fillSlot("", 52pt, ch: "-")
  HIV/AIDS #fillSlot("", 34pt, ch: "-")
  None #fillSlot("", 34pt, ch: "-")
]
#v(1pt)

#text(size: 8.6pt)[
  Whether Beneficiary wants to avail loan? Yes/No #fillSlot("", 56pt, ch: "-")
  If Yes Loan Amount #fillSlot("", 122pt, ch: "-")
]
#v(0.5pt)
#pad(left: 224pt)[
  #text(size: 8.6pt)[(Loan Amount Between 10,000 to 70,000)]
]
#v(1pt)

#text(size: 8.6pt)[
  Whether Beneficiary wants to get enrolled in Mason Training? Yes/ No #fillSlot("", 56pt, ch: "-")
]
#v(1pt)

#text(size: 8.6pt)[
  Whether Beneficiary wants to use house design typology developed for the region? Yes/ No #fillSlot("", 62pt, ch: "-")
]
#v(2.5pt)

#align(center)[
  #text(size: 10.5pt)[#underline(offset: 2pt, stroke: 0.75pt + black)[-::House Site Details ::-]]
]
#v(2pt)

#text(size: 8.6pt)[
  Site Allotted By Govt :YES/NO #fillSlot("", 34pt)
  If No, Whether Site Is Encroachment Land Of : Charagah Pond Common
]
#v(1pt)

#grid(
  columns: (1.3fr, 1fr),
  gutter: 12pt,
  align: left + horizon,
  [#text(size: 8.6pt)[Land No Encroachment Land Survey No. : #fillSlot(data.khataNo, 96pt, sz: 10pt)]],
  [#text(size: 8.6pt)[Plot No. : #fillSlot(if data.khesraNo != "" { data.khesraNo } else { data.khataKhesra }, 118pt, ch: "-", sz: 10pt)]],
)
#v(1pt)

#text(size: 8.6pt)[
  Extent Of house Site (In sq. yards) : #fillSlot("", 286pt)
]
#v(2.5pt)

#align(center)[
  #text(size: 9.5pt)[#underline(offset: 2pt, stroke: 0.7pt + black)[-::Bank Account Details::-]]
]
#v(2pt)

#text(size: 8.6pt)[Bank Name: #fillSlot("", 350pt)]
#v(1.8pt)
#text(size: 8.6pt)[Branch Name: #fillSlot("", 342pt)]
#v(1.8pt)
#text(size: 8.6pt)[IFSC Code: #fillSlot("", 358pt)]
#v(1.8pt)
#text(size: 8.6pt)[A/C No: #fillSlot("", 368pt)]
#v(1.8pt)
#text(size: 8.6pt)[Account Holder Name ( As per Bank Account) #fillSlot(data.beneficiaryName, 236pt, sz: 10.2pt)]
#v(4pt)

#box(width: 215pt)[
  #image("/arrow_double_right.svg", width: 12pt)
  #v(0.5pt)
  #text(size: 10.5pt)[लाभुक का हस्ताक्षर/अँगूठे का निशान]
  #v(2pt)
  #align(center)[
    #set par(leading: 0.40em)
    #text(size: 8.3pt)[
      लाभुक का आधार संख्या एवं खाता संख्या सही है, #linebreak()
      भौतिक सत्यापन मेरे द्वारा किया गया है, #linebreak()
      इन्हें पूर्व में आवास योजना का लाभ प्राप्त नहीं है, #linebreak()
      पंजीकरण कर भुगतान किया जा सकता है।
    ]
  ]
]

#v(1fr)
#grid(
  columns: (1fr, auto),
  align: (left + bottom, center + bottom),
  [
    #if data.hasSahayakSig {
      place(top + left, dy: -26pt)[#image("/sig_sah.png", height: 22pt, fit: "contain")]
    }
    #set par(leading: 0.46em)
    #if data.sahayakName != "" {
      text(weight: "bold", size: 9.8pt)[#data.sahayakName]
      linebreak()
    }
    #text(size: 9pt)[
      पूर्ण नाम-सह-हस्ताक्षर #linebreak()
      ग्रामीण आवास सहायक, ग्राम पंचायत #fillSlot(data.panchayatDisplay, 128pt, sz: 9.6pt, maxW: 165pt)
    ]
  ],
  [
    #if data.hasBdoSig {
      place(top + center, dy: -26pt)[#image("/sig_bdo.png", height: 22pt, fit: "contain")]
    }
    #set par(leading: 0.46em)
    #align(center)[
      #text(size: 9pt)[
        प्रति-हस्ताक्षर #linebreak()
        प्रखण्ड विकास पदाधिकारी
      ]
    ]
  ],
)

#pagebreak()

// ============================================================================
// PAGE 2: NAJARI NAKSHA & CHAUHADDI PRAMAN-PATRA (A4 PORTRAIT)
// ============================================================================
#grid(
  columns: (78pt, 1fr),
  gutter: 4pt,
  align: (left + top, center + top),
  [#pmaygLogo()],
  [
    #v(2pt)
    #text(size: 11.4pt)[
      प्रधानमंत्री आवास योजना - ग्रामीण (Awas + 2.0) 2024 अन्तर्गत प्रस्तावित आवास #linebreak()
      स्थल का नजरी नक्शा एवं चौहद्दी प्रमाण-पत्र
    ]
    #v(10pt)
    #box(
      radius: 7pt,
      stroke: 0.9pt + black,
      inset: 1.6pt,
    )[
      #box(
        radius: 5.4pt,
        stroke: 0.7pt + black,
        inset: (x: 10pt, y: 4pt),
      )[
        #text(size: 10.2pt)[प्रस्तावित आवास स्थल का नजरी नक्शा एवं चौहद्दी प्रमाण-पत्र]
      ]
    ]
  ],
)
#v(12pt)

#pad(left: 22pt)[
  #text(size: 10pt)[1. #h(6pt) लाभार्थी एवं स्थल का सामान्य विवरण]
]
#v(3pt)
#table(
  columns: (23%, 27%, 22%, 28%),
  inset: (x: 5pt, y: 3.6pt),
  stroke: 0.6pt + black,
  align: left + horizon,
  table.cell(colspan: 4)[#text(size: 9.4pt)[लाभार्थी की आधारभूत जानकारी]],
  [#text(size: 9.2pt)[लाभार्थी का नाम]], [#text(weight: "bold", size: 10pt)[#data.beneficiaryName]],
  [#text(size: 9.2pt)[पिता/पति का नाम]], [#text(weight: "bold", size: 10pt)[#data.fatherHusbandName]],
  [#text(size: 9.2pt)[PMAY(G) ID:]], [#text(weight: "bold", size: 10pt)[#data.benId]],
  [#text(size: 9.2pt)[वित्तीय वर्ष]], [#text(weight: "bold", size: 10pt)[#data.financialYear]],
  [#text(size: 9.2pt)[ग्राम/टोला/मोहल्ला]], [#text(weight: "bold", size: 10pt)[#data.village]],
  [#text(size: 9.2pt)[ग्राम पंचायत]], [#text(weight: "bold", size: 9.6pt)[#data.panchayatDisplay]],
  [#text(size: 9.2pt)[प्रखंड]], [#text(weight: "bold", size: 10pt)[#data.blockName]],
  [#text(size: 9.2pt)[जिला]], [#text(weight: "bold", size: 10pt)[#data.districtName]],
  [#text(size: 8.8pt)[खाता सं./खसरा (प्लॉट) सं.]], [#text(weight: "bold", size: 10pt)[#data.khataKhesra]],
  [#text(size: 9.0pt)[प्रस्तावित आवास क्षेत्रफल]], [#text(weight: "bold", size: 9.4pt)[#data.proposedArea]],
)
#v(10pt)

#pad(left: 22pt)[
  #text(size: 10pt)[2. #h(6pt) प्रस्तावित आवास स्थल का नजरी नक्शा (हस्तनिर्मित रेखाचित्र)]
  #v(3pt)
  #pad(left: 15pt, right: 8pt)[
    #text(size: 9.2pt)[
      निर्देशः नीचे दिए गए स्थान पर प्रस्तावित आवास भूमि, मुख्य मार्ग (सड़क/गली) एवं आसपास के प्रमुख स्थलों का स्पष्ट रेखाचित्र बनाएं।
    ]
  ]
]
#v(6pt)

#align(center)[
  #rect(
    width: 118pt,
    stroke: 0.65pt + black,
    inset: (x: 8pt, y: 6pt),
  )[
    #align(center)[
      #stack(
        dir: ttb,
        spacing: 3pt,
        text(size: 9pt)[उत्तर],
        image("/arrow_up.svg", height: 9.5pt),
        grid(
          columns: (1fr, auto, auto, 1fr),
          gutter: 6pt,
          align: (right + horizon, center + horizon, center + horizon, left + horizon),
          [#text(size: 9pt)[पश्चिम]],
          [#image("/arrow_left.svg", width: 11pt)],
          [#image("/arrow_right.svg", width: 11pt)],
          [#text(size: 9pt)[पूर्व]],
        ),
        image("/arrow_down.svg", height: 9.5pt),
        text(size: 9pt)[दक्षिण],
      )
    ]
  ]
]
#v(8pt)

#rect(
  width: 100%,
  height: 162pt,
  stroke: 0.65pt + black,
  inset: 8pt,
)[
  #align(center + horizon)[
    #text(size: 9.5pt, fill: luma(200))[(यहाँ पेंसिल या पेन से स्पष्ट नजरी नक्शा बनाएं)]
  ]
]
#v(12pt)

#pad(left: 18pt)[
  #text(size: 10pt)[3. #h(6pt) प्रस्तावित भूमि की चौहद्दी (सीमा विवरण)]
  #v(4pt)
  #table(
    columns: (1fr, 1fr, 1fr, 1fr),
    inset: (x: 4pt, y: 4.5pt),
    stroke: 0.6pt + black,
    align: center + horizon,
    [*उत्तर (North)*], [*दक्षिण (South)*], [*पूर्व (East)*], [*पश्चिम (West)*],
    table.cell(inset: (x: 5pt, y: 11pt))[#text(weight: "bold", size: 10pt)[#data.chauhaddiNorth]],
    table.cell(inset: (x: 5pt, y: 11pt))[#text(weight: "bold", size: 10pt)[#data.chauhaddiSouth]],
    table.cell(inset: (x: 5pt, y: 11pt))[#text(weight: "bold", size: 10pt)[#data.chauhaddiEast]],
    table.cell(inset: (x: 5pt, y: 11pt))[#text(weight: "bold", size: 10pt)[#data.chauhaddiWest]],
  )
]
#v(10pt)

#pad(left: 18pt, right: 6pt)[
  #text(size: 10pt)[4. #h(6pt) घोषणा एवं भौतिक सत्यापन]
  #v(3pt)
  #set par(first-line-indent: 22pt, leading: 0.56em)
  #text(size: 9.3pt)[
    प्रमाणित किया जाता है कि उपरोक्त दर्शायी गई भूमि/स्थल लाभार्थी के वैध स्वामित्व एवं दखल-कब्जे में है तथा किसी भी प्रकार के भूमि विवाद से मुक्त है। नजरी नक्शा एवं चौहद्दी का मिलान स्थल पर भौतिक रूप से सही पाया गया है।
  ]
]

#v(1fr)
#grid(
  columns: (1fr, auto),
  align: (left + bottom, center + bottom),
  [
    #text(size: 9.5pt)[लाभार्थी के हस्ताक्षर / अंगूठे का निशान]
  ],
  [
    #if data.hasSahayakSig {
      place(top + center, dy: -26pt)[#image("/sig_sah.png", height: 22pt, fit: "contain")]
    }
    #set par(leading: 0.48em)
    #align(center)[
      #if data.sahayakName != "" {
        text(weight: "bold", size: 9.8pt)[#data.sahayakName]
        linebreak()
      }
      #text(size: 9.5pt)[
        ग्रामीण आवास सहायक #linebreak()
        (हस्ताक्षर एवं मुहर)
      ]
    ]
  ],
)

#pagebreak()

// ============================================================================
// PAGE 3: SHAPATH-PATRA / AFFIDAVIT (A4 PORTRAIT)
// ============================================================================
#grid(
  columns: (78pt, 1fr),
  gutter: 4pt,
  align: (left + top, center + top),
  [#pmaygLogo()],
  [
    #v(4pt)
    #text(size: 11.4pt)[
      #underline(offset: 2pt, stroke: 0.65pt + black)[प्रधानमंत्री आवास योजना - ग्रामीण (Awas + 2.0) 2024 सूची अन्तर्गत लाभ प्राप्त करने] #linebreak()
      #underline(offset: 2pt, stroke: 0.65pt + black)[वाले लाभार्थी का शपथ-पत्र।]
    ]
  ],
)
#v(-6pt)
#box(width: 100%, height: 82pt)[
  #place(top + center, dy: 12pt)[
    #box(
      radius: 6pt,
      stroke: 0.9pt + black,
      inset: 1.5pt,
    )[
      #box(
        radius: 4.5pt,
        stroke: 0.7pt + black,
        inset: (x: 10pt, y: 3.5pt),
      )[
        #text(size: 11pt)[#underline(offset: 2pt, stroke: 0.65pt + black)[शपथ-पत्र]]
      ]
    ]
  ]
  #place(top + right)[
    #rect(
      width: 76pt,
      height: 82pt,
      stroke: 0.8pt + black,
      align(center + horizon)[#text(size: 9.5pt)[PHOTO]],
    )
  ]
]
#v(4pt)

#box(width: 100%)[
  #text(size: 9pt)[
    #h(18pt) मैं #fillSlot(data.beneficiaryName, 120pt, sz: 10pt, maxW: 155pt)
    #h(1fr)
    पिता/पति #fillSlot(data.fatherHusbandName, 120pt, sz: 10pt, maxW: 155pt)
    #h(1fr)
    पति के पिता #fillSlot("", 96pt)
  ]
]
#v(5pt)
#box(width: 100%)[
  #text(size: 9pt)[
    PMAY(G)Awaas+2.0 ID #fillSlot(data.benId, 96pt, sz: 9.8pt)
    #h(1fr)
    वित्तीय वर्ष #fillSlot(data.financialYear, 60pt, sz: 9.8pt)
    #h(1fr)
    कोटि #fillSlot(data.category, 48pt, sz: 9.6pt)
    #h(1fr)
    ग्राम/टोला #fillSlot(data.village, 68pt, sz: 9.6pt, maxW: 95pt)
  ]
]
#v(5pt)
#box(width: 100%)[
  #text(size: 9pt)[
    वार्डसं० #fillSlot(data.wardNo, 38pt, sz: 9.6pt)
    #h(1fr)
    ग्राम पंचायत #fillSlot(data.panchayatDisplay, 108pt, sz: 9.4pt, maxW: 145pt)
    #h(1fr)
    पोस्ट #fillSlot("", 64pt)
    #h(1fr)
    थाना #fillSlot("", 64pt)
    #h(1fr)
    प्रखण्ड-
  ]
]
#v(4pt)
#text(size: 9pt)[
  खिजरसराय, अनुमण्डल-नीमचक बथानी, जिला-गया का स्थायी निवासी हूँ। मैं यह सच-सच हलफन बयान करता/करती हूँ-
]
#v(6pt)

#let affidavitPoints = (
  "मेरे पास पक्की छत और / या पक्की दीवारों वाले मकानों नहीं है।",
  "मेरे पास दो या दो से अधिक कमरों के मकान नहीं है।",
  "मेरे पास मोटरयुक्त तिपहिया / चौपहिया वाहन नहीं है।",
  "मेरे पास मशीनी तिपहिया / चौपहिया कृषि उपकरण इत्यादि नहीं है।",
  "मेरे पास 50,000 रु० अथवा इससे अधिक ऋण सीमा वाले किसान क्रेडिट कार्ड नहीं है।",
  "मेरे परिवार में कोई सदस्य सरकारी कर्मचारी नहीं है।",
  "सरकार के पास पंजीकृत गैर-कृषि उद्यमवाले परिवार नहीं है।",
  "मेरे परिवार का कोई भी सदस्य 15,000 रु० से अधिक प्रति माह नहीं कमा रहा है।",
  "मेरे परिवार द्वारा कोई आयकर नहीं दिया जाता है।",
  "मेरे परिवार द्वारा कोई व्यवसाय कर नहीं दिया जाता है।",
  "मेरे परिवार के पास 2.5 एकड़ या इससे अधिक सिंचित भूमि नहीं है।",
  "मेरे परिवार के पास 5 एकड़ से अधिक असिंचित भूमि नहीं है।",
  "यह है कि मुझे या मेरे परिवार के किसी भी सदस्य को पूर्व में इंदिरा आवास अथवा अन्य किसी सरकारी आवास योजना अन्तर्गत किसी तरह का सहायता अनुदान या लाभ प्राप्त नहीं हुआ है।",
  "यह है कि मुझे या मेरे परिवार में किसी सदस्य को पूर्व में कोई भी पक्का मकान उपलब्ध नहीं है तथा किसी अन्य पंचायत/स्थान पर भी कोई मेरा पक्का मकान नहीं है।",
)

#pad(left: 14pt)[
  #set par(leading: 0.48em)
  #for (idx, item) in affidavitPoints.enumerate() {
    block(above: 0pt, below: 5.2pt)[
      #grid(
        columns: (20pt, 1fr),
        gutter: 4pt,
        align: (right + top, left + top),
        [#text(size: 9pt)[#(str(idx + 1) + ".")]],
        [#text(size: 9pt)[#item]],
      )
    ]
  }
]
#v(6pt)

#pad(left: 6pt)[
  #set par(first-line-indent: 34pt, leading: 0.56em)
  #text(size: 9.2pt)[
    यह कि मेरे पास प्रधानमंत्री आवास योजना अर्न्तगत आवास बनाने हेतु कम से कम निजी जमीन 25 वर्गमीटर / 269 वर्गफीट उपलब्ध है। जिस पर मेरा शांतिपूर्वक दखिल कब्जा मे है, जिसका जियो टेगिंग करवाया गया है एवं इसी भूमि पर आवास निर्माण करुंगा/करुगी। जिसका विवरण इस प्रकार है:-
  ]
]
#v(6pt)

#pad(left: 6pt)[
  #box(width: 100%)[
    #text(size: 9.2pt)[
      खाता संख्या #fillSlot(data.khataNo, 88pt, sz: 10pt)
      #h(1fr)
      खेसरा संख्या #fillSlot(data.khesraNo, 106pt, sz: 10pt)
      #h(1fr)
      रकवा #fillSlot("", 126pt)
    ]
  ]
  #v(6pt)
  #grid(
    columns: (1.08fr, 1fr),
    gutter: 12pt,
    align: left + horizon,
    [#text(size: 9.2pt)[चौहद्दी :-उत्तर #fillSlot(data.chauhaddiNorth, 138pt, sz: 10pt, maxW: 185pt)]],
    [#text(size: 9.2pt)[दक्षिण #fillSlot(data.chauhaddiSouth, 165pt, sz: 10pt, maxW: 195pt)]],
  )
  #v(6pt)
  #grid(
    columns: (1.08fr, 1fr),
    gutter: 12pt,
    align: left + horizon,
    [#text(size: 9.2pt)[पूरब #fillSlot(data.chauhaddiEast, 165pt, sz: 10pt, maxW: 205pt)]],
    [#text(size: 9.2pt)[पश्चिम #fillSlot(data.chauhaddiWest, 165pt, sz: 10pt, maxW: 195pt)]],
  )
]
#v(8pt)

#set par(first-line-indent: 32pt, leading: 0.56em)
#text(size: 9.2pt)[
  मैं घोषणा करता/करती हूँ कि कंडिका 01 से 14 तक उपरोक्त बिन्दु सत्य है। और यदि भविष्य में गलत पाया जाता है तो मैं उचित कानुनी कार्रवाई के लिए दोषी होऊँगा तथा इस मद में मेरे द्वारा ली गई राशि ब्याज सहित मुझसे वसूलनीय होगी।
]

#v(1fr)
#align(right)[
  #text(size: 9.5pt)[लाभार्थी का हस्ताक्षर/अंगूठा का निशान]
]
`;
