# Visualizador integrado

Fonte do visualizador publicada junto com o OryonCash. `npm run build` na raiz instala as dependências travadas, gera `public/bim` e compila o Next.js.

Não contém modelos de clientes. Os dados vêm exclusivamente das rotas autenticadas `/portal/manifesto`, `/portal/arquivo` e `/portal/configuracao`. Não usa o IndexedDB do protótipo local.

Leitura direta: IFC, ORYON v2, GLB, GLTF incorporado, OBJ sem recursos externos, STL e PLY. PDF e imagens abrem no navegador. NWD/NWC/DWG/RVT precisam de conversão anterior. Não há serviço Autodesk contratado nem conversor proprietário incluído.
