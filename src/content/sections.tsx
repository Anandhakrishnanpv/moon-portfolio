import type { ReactNode } from 'react'

/**
 * Each portfolio section's content, by station id (content/stations.ts), rendered in the station panel
 * (components/StationUI.tsx). Every fact comes from the owner's résumé.
 */
export const SECTION_CONTENT: Record<string, ReactNode> = {
  start: (
    <>
      <h3 className="cv-name">Anandhakrishnan P V</h3>
      <p className="cv-role">Software Developer</p>
      <p>
        Follow the gold route on the minimap to each station. Press <kbd>Q</kbd> to drive there and <kbd>E</kbd> to open a station.
      </p>
    </>
  ),

  about: (
    <>
      <h3>Career objective</h3>
      <p>
        Software Developer with hands-on experience in Python, Java, web application development, and database management. Skilled in building scalable
        applications, implementing object-oriented design principles, and collaborating in team-based projects. Seeking to contribute to a dynamic development
        team by delivering efficient, maintainable, and user-focused software solutions.
      </p>
      <h3>Interpersonal skills</h3>
      <ul className="cv-list">
        <li>Efficient at multi-tasking and managing deadlines</li>
        <li>Leadership skill – Lead Coordinator, BCA Department Fest 2023</li>
        <li>Quick learner with a growth mindset</li>
        <li>Highly adaptable to new tools and environments</li>
      </ul>
      <h3>Extra-curricular activities</h3>
      <ul className="cv-items">
        <li>
          <p className="cv-row">
            <strong>Active Member of the Junior Red Cross</strong>
            <span className="cv-date">2016 – 2019</span>
          </p>
          <p>Engaged in humanitarian service, health awareness, and community support initiatives.</p>
        </li>
        <li>
          <p className="cv-row">
            <strong>Scouts Member</strong>
            <span className="cv-date">2019 – 2021</span>
          </p>
          <p>Participated in leadership, discipline, and team-building activities through scouting programs.</p>
        </li>
      </ul>
    </>
  ),

  skills: (
    <dl className="cv-skills">
      <dt>Programming languages</dt>
      <dd>
        <span>Python</span>, <span>Java</span>, <span>MySQL</span>
      </dd>
      <dt>Cloud &amp; platforms</dt>
      <dd>
        <span>Amazon Web Services</span>, <span>Android Studio</span>, <span>Figma</span>, <span>VS Code</span>, <span>Linux</span>
      </dd>
      <dt>Technologies &amp; frameworks</dt>
      <dd>
        <span>Machine Learning</span>, <span>Deep Learning</span>
      </dd>
      <dt>Version control &amp; concepts</dt>
      <dd>
        <span>Git</span>, <span>GitHub</span>, <span>Object-Oriented Programming (OOP)</span>, <span>The Software Development Life Cycle (SDLC)</span>
      </dd>
    </dl>
  ),

  projects: (
    <>
      <section className="cv-entry" aria-labelledby="cv-ids">
        <div className="cv-row">
          <h3 id="cv-ids">Intrusion Detection System</h3>
          <span className="cv-date">2025</span>
        </div>
        <p className="cv-meta">Machine Learning Project</p>
        <ul className="cv-list">
          <li>
            Machine learning–based intrusion detection system using the CIC-IDS 2018 dataset, with an end-to-end pipeline in Python, Pandas, and Scikit-learn
          </li>
          <li>Optimized an SVM classifier with GridSearchCV to achieve <b className="cv-stat">92%</b> detection accuracy</li>
          <li>Improved minority attack detection by <b className="cv-stat">25%</b> using SMOTE</li>
          <li>Reduced feature dimensionality by <b className="cv-stat">40%</b> with PCA</li>
          <li>Visualized patterns across <b className="cv-stat">15+</b> network attack categories using Matplotlib</li>
        </ul>
      </section>
      <section className="cv-entry" aria-labelledby="cv-pos">
        <div className="cv-row">
          <h3 id="cv-pos">Point of Sale Management System</h3>
          <span className="cv-date">Jan 2024 – May 2024</span>
        </div>
        <p className="cv-meta">Group Project, team of 2</p>
        <ul className="cv-list">
          <li>Web-based POS application to automate canteen operations, including order management, billing, and daily revenue tracking</li>
          <li>
            Real-time order processing, invoicing, and a product management dashboard using HTML, CSS, JavaScript, PHP, and Bootstrap, improving transaction
            efficiency and operational workflow
          </li>
          <li>User-friendly interface that enabled staff to manage daily activities with minimal training and reduced manual effort</li>
        </ul>
      </section>
    </>
  ),

  experience: (
    <>
      <h3>Internship</h3>
      <ul className="cv-items">
        <li>
          <p>
            <strong>Digital Marketing Intern</strong>
          </p>
          <p className="cv-meta">ipsr Solutions Limited</p>
        </li>
      </ul>
      <h3>Achievements</h3>
      <ul className="cv-list">
        <li>Tech team member – Designed and developed the official website for Savishkara, a flagship tech event at Amrita Vishwa Vidyapeetham</li>
      </ul>
      <h3>Workshops attended</h3>
      <ul className="cv-items">
        <li>
          <p className="cv-row">
            <strong>HACKEROPS: Offensive Security &amp; Digital Footprinting</strong>
            <span className="cv-date">August 2024</span>
          </p>
          <p className="cv-meta">Amrita Vishwa Vidyapeetham, Kochi</p>
        </li>
        <li>
          <p className="cv-row">
            <strong>Mininet: SDN Playground</strong>
            <span className="cv-date">August 2025</span>
          </p>
          <p className="cv-meta">Amrita Vishwa Vidyapeetham, Kochi</p>
        </li>
      </ul>
    </>
  ),

  education: (
    <ul className="cv-items">
      <li>
        <p className="cv-row">
          <strong>Master of Computer Applications</strong>
          <span className="cv-date">2024 – 2026</span>
        </p>
        <p className="cv-meta">Amrita Vishwa Vidyapeetham, Kochi</p>
        <p>CGPA: 6.9 (In Progress)</p>
      </li>
      <li>
        <p className="cv-row">
          <strong>Bachelor of Computer Applications</strong>
          <span className="cv-date">2021 – 2024</span>
        </p>
        <p className="cv-meta">Marian College Kuttikkanam (Autonomous), Idukki</p>
        <p>CGPA: 6.68</p>
      </li>
      <li>
        <p className="cv-row">
          <strong>Higher Secondary Education</strong>
          <span className="cv-date">2019 – 2021</span>
        </p>
        <p className="cv-meta">Kerala Board of Higher Secondary Education</p>
        <p>Percentage: 93.1%</p>
      </li>
      <li>
        <p className="cv-row">
          <strong>Secondary Education</strong>
          <span className="cv-date">2019</span>
        </p>
        <p className="cv-meta">Kerala Board of Secondary Education School</p>
        <p>Percentage: 85%</p>
      </li>
    </ul>
  ),

  certifications: (
    <ul className="cv-items">
      <li>
        <p className="cv-row">
          <strong>Microsoft Office Specialist: Associate (Office 2019)</strong>
          <span className="cv-date">2023</span>
        </p>
        <p className="cv-meta">Issued by Certiport</p>
      </li>
      <li>
        <p className="cv-row">
          <strong>Practical Malware Analysis &amp; Triage</strong>
          <span className="cv-date">March 2, 2025</span>
        </p>
        <p className="cv-meta">Issued by TCM Security · Certificate ID: cert_yxntjdjb</p>
      </li>
      <li>
        <p className="cv-row">
          <strong>Practical Web Application Security and Testing</strong>
          <span className="cv-date">May 2, 2025</span>
        </p>
        <p className="cv-meta">Issued by TCM Security · Certificate ID: cert_sd2s1hy5</p>
      </li>
      <li>
        <p className="cv-row">
          <strong>AWS Certified Cloud Practitioner</strong>
          <span className="cv-date">March 2025</span>
        </p>
        <p className="cv-meta">CIR, Amrita Vishwa Vidyapeetham, Coimbatore</p>
      </li>
    </ul>
  ),

  contact: (
    <dl className="cv-contact">
      <dt>Email</dt>
      <dd>
        <a href="mailto:ananthak676@gmail.com">ananthak676@gmail.com</a>
      </dd>
      <dt>Phone</dt>
      <dd>
        <a href="tel:+918113028055">+91 81130 28055</a>
      </dd>
      <dt>LinkedIn</dt>
      <dd>
        <a href="https://linkedin.com/in/anandhakrishnan-pv" target="_blank" rel="noreferrer">
          linkedin.com/in/anandhakrishnan-pv
        </a>
      </dd>
      <dt>GitHub</dt>
      <dd>
        <a href="https://github.com/Anandhakrishnanpv" target="_blank" rel="noreferrer">
          github.com/Anandhakrishnanpv
        </a>
      </dd>
    </dl>
  ),
}
