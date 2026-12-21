"""Texte d'un PDF, sur la sortie standard : `python3 -I pdftexte.py document.pdf`.

Dépend de pypdf et de cryptography (certains PDF officiels, comme ceux de Finances Québec,
sont chiffrés en AES sans mot de passe d'ouverture). Voir README.md.
"""
import sys

import pypdf

lecteur = pypdf.PdfReader(sys.argv[1])
sys.stdout.write("\n".join((p.extract_text() or "") for p in lecteur.pages))
