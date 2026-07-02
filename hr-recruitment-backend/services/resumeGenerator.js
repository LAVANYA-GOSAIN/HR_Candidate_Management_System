const PDFDocument = require('pdfkit');

/**
 * Generates a professional resume PDF from builder data.
 * @param {Object} data - Resume builder data.
 * @returns {Promise<Buffer>} - Resolves with the PDF file buffer.
 */
function generateResumePdf(data) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 50, bottom: 50, left: 50, right: 50 }
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));

      const { personalInfo = {}, summary = '', skills = [], projects = [], education = [], experience = [] } = data;

      // 1. Header (Personal Information)
      const firstName = personalInfo.first_name || '';
      const middleName = personalInfo.middle_name ? ` ${personalInfo.middle_name}` : '';
      const lastName = personalInfo.last_name || '';
      const fullName = `${firstName}${middleName} ${lastName}`.trim() || 'Candidate Name';

      doc.fillColor('#1e3a8a') // Deep Indigo
         .font('Helvetica-Bold')
         .fontSize(22)
         .text(fullName, { align: 'center' });

      doc.moveDown(0.2);

      const contactDetails = [];
      if (personalInfo.email) contactDetails.push(personalInfo.email);
      if (personalInfo.phone) contactDetails.push(personalInfo.phone);
      if (personalInfo.address) contactDetails.push(personalInfo.address);

      doc.fillColor('#4b5563') // Gray
         .font('Helvetica')
         .fontSize(9.5)
         .text(contactDetails.join('  |  '), { align: 'center' });

      doc.moveDown(0.8);

      // Helper to draw section title
      function drawSectionHeader(title) {
        doc.moveDown(0.5);
        doc.fillColor('#1e3a8a')
           .font('Helvetica-Bold')
           .fontSize(12)
           .text(title.toUpperCase());
        
        // Underline line
        const y = doc.y + 2;
        doc.moveTo(50, y)
           .lineTo(545, y)
           .strokeColor('#cbd5e1')
           .lineWidth(1)
           .stroke();
        
        doc.moveDown(0.6);
      }

      // 2. Professional Summary Section
      if (summary && summary.trim()) {
        drawSectionHeader('Professional Summary');
        doc.fillColor('#1f2937') // Dark Gray
           .font('Helvetica')
           .fontSize(10)
           .lineGap(3)
           .text(summary, { align: 'justify' });
        doc.moveDown(0.5);
      }

      // 3. Skills Section
      if (skills && skills.length > 0) {
        drawSectionHeader('Skills');
        doc.fillColor('#1f2937')
           .font('Helvetica-Bold')
           .fontSize(10);
        
        // Output skills as bullet-like tag list or nicely separated
        const skillsText = skills.map(s => s.trim()).join('  •  ');
        doc.font('Helvetica')
           .text(skillsText, { align: 'left' });
        doc.moveDown(0.5);
      }

      // 4. Experience Section
      if (experience && experience.length > 0) {
        drawSectionHeader('Work Experience');
        
        experience.forEach((exp) => {
          const company = exp.company_name || 'Company Name';
          const role = exp.designation || 'Designation';
          const start = exp.start_date ? new Date(exp.start_date).toLocaleDateString(undefined, { year: 'numeric', month: 'short' }) : '';
          const end = exp.currently_working ? 'Present' : (exp.end_date ? new Date(exp.end_date).toLocaleDateString(undefined, { year: 'numeric', month: 'short' }) : '');
          const durationText = start || end ? `(${start} - ${end})` : '';

          doc.fillColor('#111827') // Almost Black
             .font('Helvetica-Bold')
             .fontSize(10.5)
             .text(`${role} at ${company}`, { continued: true })
             .fillColor('#6b7280') // Muted grey for duration
             .font('Helvetica-Oblique')
             .fontSize(9.5)
             .text(`   ${durationText}`, { align: 'right' });

          doc.moveDown(0.2);

          if (exp.responsibilities && exp.responsibilities.trim()) {
            doc.fillColor('#374151') // Gray-700
               .font('Helvetica')
               .fontSize(9.5)
               .lineGap(2)
               .text(exp.responsibilities, { align: 'left' });
          }
          doc.moveDown(0.8);
        });
      }

      // 5. Education Section
      if (education && education.length > 0) {
        drawSectionHeader('Education');

        education.forEach((edu) => {
          const qual = edu.qualification || 'Degree/Qualification';
          const isSchool = qual === '10th Grade' || qual === '12th Grade';
          const schoolOrUniv = isSchool 
            ? (edu.institute_name || '') 
            : (edu.university || edu.institute_name || '');
          const year = edu.year_of_passing ? `Passed: ${edu.year_of_passing}` : '';
          const pct = edu.percentage 
            ? (isSchool ? `Percentage: ${edu.percentage}%` : `CGPA: ${edu.percentage}`)
            : '';
          
          doc.fillColor('#111827')
             .font('Helvetica-Bold')
             .fontSize(10.5)
             .text(qual);
          
          if (schoolOrUniv) {
            doc.fillColor('#374151')
               .font('Helvetica')
               .fontSize(9.5)
               .text(schoolOrUniv);
          }
          
          if (year || pct) {
            const meta = [year, pct].filter(Boolean).join('  |  ');
            doc.fillColor('#4b5563')
               .font('Helvetica-Oblique')
               .text(meta);
          }
          doc.moveDown(0.6);
        });
      }

      // 6. Projects Section
      if (projects && projects.length > 0) {
        drawSectionHeader('Projects');

        projects.forEach((proj) => {
          const title = proj.title || 'Project Title';
          const duration = proj.duration ? `(${proj.duration})` : '';
          const tech = proj.technologies ? `Technologies: ${proj.technologies}` : '';
          
          doc.fillColor('#111827')
             .font('Helvetica-Bold')
             .fontSize(10.5)
             .text(title, { continued: true })
             .fillColor('#6b7280')
             .font('Helvetica-Oblique')
             .fontSize(9.5)
             .text(`   ${duration}`, { align: 'right' });

          if (tech) {
            doc.moveDown(0.15);
            doc.fillColor('#4f46e5') // Indigo
               .font('Helvetica-Bold')
               .fontSize(9)
               .text(tech);
          }

          if (proj.description && proj.description.trim()) {
            doc.moveDown(0.15);
            doc.fillColor('#374151')
               .font('Helvetica')
               .fontSize(9.5)
               .lineGap(2)
               .text(proj.description, { align: 'left' });
          }
          doc.moveDown(0.8);
        });
      }

      // End PDF document writing
      doc.end();

    } catch (err) {
      reject(err);
    }
  });
}

module.exports = {
  generateResumePdf
};
