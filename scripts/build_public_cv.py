#!/usr/bin/env python3
"""Build the one-page public CV from already published website information.

Requires reportlab. Run from any directory:
    python scripts/build_public_cv.py

The public overview intentionally omits private contact details and education
institutions/dates. Research and contributor credits must be preserved in edits.
"""
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "assets" / "Zohreh-Kaheh-CV.pdf"
SITE = "https://dr-zohrehkaheh.github.io"
NAVY = colors.HexColor("#123447")
TEAL = colors.HexColor("#007D7C")
INK = colors.HexColor("#334D5E")
RULE = colors.HexColor("#B7CDDA")
PAGE_W, PAGE_H = A4
LEFT, RIGHT = 40, PAGE_W - 40
WIDTH = RIGHT - LEFT


def build() -> None:
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    pdf = canvas.Canvas(str(OUTPUT), pagesize=A4, invariant=1, pageCompression=1)
    pdf.setTitle("Zohreh Kaheh | Research, University Teaching & Applied Analytics")
    pdf.setAuthor("Zohreh Kaheh")
    pdf.setSubject("Public professional overview: research, teaching and applied projects")
    body_style = ParagraphStyle(
        "body", fontName="Helvetica", fontSize=10, leading=13,
        textColor=INK, alignment=TA_LEFT, spaceBefore=0, spaceAfter=0,
    )
    institute_style = ParagraphStyle(
        "institution", parent=body_style, fontSize=9.8, leading=12.8,
        textColor=TEAL,
    )
    y = PAGE_H - 35

    def paragraph(text: str, *, style=body_style, after=0) -> None:
        nonlocal y
        p = Paragraph(text, style)
        _, height = p.wrap(WIDTH, PAGE_H)
        p.drawOn(pdf, LEFT, y - height)
        y -= height + after

    def section(title: str) -> None:
        nonlocal y
        y -= 13
        pdf.setFillColor(TEAL)
        pdf.setFont("Helvetica-Bold", 10)
        pdf.drawString(LEFT, y, title)
        pdf.setStrokeColor(RULE)
        pdf.setLineWidth(0.45)
        pdf.line(LEFT, y - 6, RIGHT, y - 6)
        y -= 21

    def entry(title: str, detail: str, text: str, *, institution=None, url=None) -> None:
        nonlocal y
        pdf.setFillColor(NAVY)
        pdf.setFont("Helvetica-Bold", 10.8)
        title_width = pdf.stringWidth(title, "Helvetica-Bold", 10.8)
        detail_width = pdf.stringWidth(detail, "Helvetica-Bold", 9.3)
        assert title_width + detail_width + 16 <= WIDTH, title
        pdf.drawString(LEFT, y, title)
        if url:
            pdf.linkURL(url, (LEFT, y - 2, LEFT + title_width, y + 11), relative=0)
            pdf.setStrokeColor(NAVY)
            pdf.setLineWidth(0.35)
            pdf.line(LEFT, y - 1.7, LEFT + title_width, y - 1.7)
        pdf.setFont("Helvetica-Bold", 9.3)
        pdf.drawRightString(RIGHT, y, detail)
        y -= 6
        if institution:
            paragraph(escape(institution), style=institute_style, after=3)
        paragraph(text, after=13)

    pdf.setStrokeColor(TEAL)
    pdf.setLineWidth(2)
    pdf.line(LEFT, y, LEFT + 45, y)
    y -= 30
    pdf.setFont("Times-Bold", 27)
    pdf.setFillColor(NAVY)
    pdf.drawString(LEFT, y, "Dr Zohreh Kaheh")
    pdf.setFont("Helvetica-Bold", 10)
    pdf.drawRightString(RIGHT, y, "Helsinki, Finland")
    y -= 20
    pdf.setFont("Helvetica-Bold", 13)
    pdf.setFillColor(TEAL)
    pdf.drawString(LEFT, y, "Operations Research, Data Science & University Teaching")
    y -= 23
    links = [
        ("Portfolio", SITE + "/"),
        ("LinkedIn", "https://www.linkedin.com/in/dr-zohreh-kaheh/"),
        ("GitHub", "https://github.com/DR-ZohrehKaheh"),
        ("Teaching", SITE + "/teaching.html"),
        ("Applied projects", SITE + "/software.html"),
        ("Publications", SITE + "/publications.html"),
        ("ORCID", "https://orcid.org/0000-0002-8518-8545"),
    ]
    pdf.setFont("Helvetica", 10)
    widths = [pdf.stringWidth(label, "Helvetica", 10) for label, _ in links]
    gap = (WIDTH - sum(widths)) / (len(links) - 1)
    x = LEFT
    for (label, url), width in zip(links, widths):
        pdf.drawString(x, y, label)
        pdf.linkURL(url, (x, y - 2, x + width, y + 11), relative=0)
        pdf.setLineWidth(0.35)
        pdf.line(x, y - 2, x + width, y - 2)
        x += width + gap
    y -= 18
    paragraph(
        "Researcher and lecturer in operations research and data science, with postdoctoral experience at the "
        "Universities of Edinburgh and Vaasa. I develop forecasting and optimisation models for procurement, "
        "logistics and energy systems, combining statistical modelling, operational constraints and reproducible "
        "evaluation. My university teaching and supervision connect quantitative methods with research practice."
    )
    section("SELECTED ACADEMIC & RESEARCH EXPERIENCE")
    entry(
        "Lecturer & Module Leader", "2024 - 2026",
        "Led quantitative modules for cohorts of over 100 students. Supervised eight undergraduate projects across "
        "two academic years, covering modelling, implementation and evaluation.",
        institution="Brunel University London-NCUT Joint School, Beijing, China",
    )
    entry(
        "Postdoctoral Researcher", "2023 - 2024",
        "Researched manufacturing, logistics optimisation and energy management. Received a Riitta and Jorma J. "
        "Takanen Foundation grant for research on optimising manufacturing and logistics processes.",
        institution="University of Vaasa, Finland",
    )
    entry(
        "Postdoctoral Researcher", "2021 - 2022",
        "Contributed mathematical models for construction workflow planning to the EU-funded COGITO digital twin "
        "project. Tutored postgraduate students in combinatorial optimisation and Bayesian theory.",
        institution="University of Edinburgh, United Kingdom",
    )
    entry(
        "Research Assistant / Niroo Research Institute, Iran", "2017 - 2021",
        "Contributed to peak-load forecasting and analysis of demand drivers for Tehran's distribution network "
        "and to research on demand response in the power sector.",
    )
    section("SELECTED RESEARCH SOFTWARE & APPLIED PROJECTS")
    entry(
        "Supply Chain Decision Lab", "Python / SciPy / Streamlit",
        "Built a tool to compare four procurement policies. In 5,000 simulated stress scenarios, a risk-aware policy "
        "raised mean demand fulfilment from 91.51% to 93.36% versus minimising expected cost. In the baseline "
        "simulation the same policy cost 1.94% more on average.",
        url=SITE + "/procurement.html",
    )
    entry(
        "E-commerce Delivery Risk Ranking", "XGBoost / scikit-learn",
        "Built a dashboard to prioritise delivery reviews. In a historical test of 12,507 orders with confirmed delivery "
        "dates, the top 10% by model score contained 18.1% of all late deliveries. Checked calibration across periods.",
        url="https://github.com/DR-ZohrehKaheh/ai-delivery-risk-intelligence",
    )
    entry(
        "Marketplace SQL Analytics", "SQLite / Python",
        "Developed nine reports on customer segments, seller concentration and category sales. Independently "
        "checked SQL results in Python on 99,441 historical orders and 112,650 order items.",
        url=SITE + "/sellers.html",
    )
    entry(
        "Short-Term Load Forecasting Benchmark", "Time series / PyTorch",
        "Supervised Lei Xing's original project and contributed to development and validation of a nine-model "
        "electricity demand benchmark. All nine predictors were evaluated on the same 4,224 hourly PJM test targets.",
        url="https://github.com/DR-ZohrehKaheh/load-forecasting-benchmark",
    )
    section("TECHNICAL SKILLS")
    paragraph(
        "Python, SQL, SQLite, R, GAMS, MATLAB, GitHub Actions, Streamlit, XGBoost, scikit-learn and PyTorch.<br/>"
        "Stochastic optimisation, Monte Carlo simulation, Bayesian computation and temporal and spatial validation."
    )
    section("EDUCATION")
    paragraph(
        "<b>PhD in Industrial Engineering &nbsp; / &nbsp; MSc in Industrial Engineering &nbsp; / &nbsp; BSc in Statistics</b>"
    )
    assert y >= 32, f"CV exceeds one-page layout: bottom at {y:.1f} pt"
    pdf.showPage()
    pdf.save()
    print(f"Built {OUTPUT.name}: one page, bottom margin {y:.1f} pt")


if __name__ == "__main__":
    build()
