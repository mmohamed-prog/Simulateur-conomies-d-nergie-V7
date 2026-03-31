export async function submitLeadToFormspree(formspreeUrl, project, auditResult) {
  const payload = {
    firstName: project.contact.firstName,
    lastName: project.contact.lastName,
    company: project.contact.company,
    email: project.contact.email,
    phone: project.contact.phone,
    consent: project.contact.consent,
    projectName: project.meta.projectName,
    customerType: project.meta.customerType,
    objective: project.meta.objective,
    sitesCount: project.sites.length,
    portfolioScore: auditResult?.portfolio?.avgScore,
    portfolioEnergyLabel: auditResult?.portfolio?.energyLabel,
    portfolioClimateLabel: auditResult?.portfolio?.climateLabel,
    savingsEur: Math.round(auditResult?.portfolio?.savingsEur || 0),
    netCapex: Math.round(auditResult?.portfolio?.netCapex || 0)
  };

  const response = await fetch(formspreeUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!response.ok) throw new Error('Échec envoi Formspree');
  return response.json();
}
