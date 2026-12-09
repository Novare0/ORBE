export async function parseCSV(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        let text = event.target.result;
        // Remover marca BOM si existe
        if (text.charCodeAt(0) === 0xFEFF) {
          text = text.slice(1);
        }
        const lines = text.split(/\r\n|\n/).filter(line => line.trim() !== '');
        if (lines.length === 0) {
          throw new Error("El archivo CSV está vacío.");
        }
        // Detección automática de delimitador (, ; \t)
        const firstLine = lines[0];
        const commaCount = (firstLine.match(/,/g) || []).length;
        const semicolonCount = (firstLine.match(/;/g) || []).length;
        const tabCount = (firstLine.match(/\t/g) || []).length;
        
        let delimiter = ',';
        if (semicolonCount > commaCount && semicolonCount > tabCount) delimiter = ';';
        else if (tabCount > commaCount && tabCount > semicolonCount) delimiter = '\t';

        const headers = firstLine.split(delimiter).map(h => h.trim().replace(/^["']|["']$/g, ''));
        const rows = [];

        for (let i = 1; i < lines.length; i++) {
          const values = lines[i].split(delimiter).map(v => v.trim().replace(/^["']|["']$/g, ''));
          const rowObj = {};
          headers.forEach((header, index) => {
            rowObj[header || `col_${index + 1}`] = values[index] !== undefined ? values[index] : '';
          });
          rowObj._id = `ROW-${String(i).padStart(4, '0')}`;
          rows.push(rowObj);
        }

        resolve({ headers, rows, delimiter });
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsText(file, 'UTF-8');
  });
}

import { parseCSV } from './modules/csv.js';

document.addEventListener('DOMContentLoaded', () => {
  const fileInput = document.querySelector('#file-import-input'); // Ajusta según el selector de tu HTML
  if (fileInput) {
    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const data = await parseCSV(file);
        console.log("Archivo importado con éxito:", data);
        // Inicializar el espacio de trabajo con los datos cargados
      } catch (err) {
        console.error("Error al interpretar el archivo:", err);
      }
    });
  }
});