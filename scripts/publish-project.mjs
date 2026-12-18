import { readFile, writeFile } from 'node:fs/promises'

const projectsFile = new URL('../src/data/published-projects.json', import.meta.url)

function text(field, name, limit, required = true) {
  const value = (process.env[field] ?? '').trim()
  if ((required && !value) || value.length > limit || /[\u0000-\u001f\u007f]/u.test(value)) {
    throw new Error(`${name} must be ${required ? '1 to' : 'at most'} ${limit} characters on one line.`)
  }
  return value
}

function httpsUrl(field, name) {
  const value = text(field, name, 2048, false)
  if (!value) return ''
  const url = URL.parse(value)
  if (!url || url.protocol !== 'https:' || url.username || url.password) {
    throw new Error(`${name} must be a public HTTPS URL.`)
  }
  return url.href
}

try {
  const runId = process.env.GITHUB_RUN_ID ?? ''
  if (!/^\d+$/.test(runId)) throw new Error('A workflow run ID is required.')

  const category = text('PROJECT_CATEGORY', 'Category', 20)
  const status = text('PROJECT_STATUS', 'Status', 20)
  const year = text('PROJECT_YEAR', 'Year', 4, false) || String(new Date().getUTCFullYear())
  if (!['Product', 'AI / ML', 'Systems'].includes(category)) throw new Error('Choose a listed category.')
  if (!['Live', 'Complete', 'In Progress'].includes(status)) throw new Error('Choose a listed status.')
  if (!/^20\d{2}$/.test(year)) throw new Error('Year must be between 2000 and 2099.')

  const tech = [...new Set(text('PROJECT_TECH', 'Tools', 260, false)
    .split(',').map(item => item.trim()).filter(Boolean))]
  if (tech.length > 8 || tech.some(item => item.length > 35)) {
    throw new Error('Enter up to eight tools, each at most 35 characters.')
  }

  const project = {
    id: `project-${runId}`,
    title: text('PROJECT_TITLE', 'Title', 55),
    category,
    description: text('PROJECT_DESCRIPTION', 'Description', 310),
    year,
    status,
    tech,
    link: httpsUrl('PROJECT_LINK', 'Project link'),
    image: httpsUrl('PROJECT_IMAGE', 'Cover image'),
  }

  const projects = JSON.parse(await readFile(projectsFile, 'utf8'))
  if (!Array.isArray(projects)) throw new Error('The existing project list is invalid.')
  const existing = projects.find(item => item.id === project.id)
  if (existing) {
    if (JSON.stringify(existing) !== JSON.stringify(project)) {
      throw new Error('This run has already published a different entry.')
    }
    console.log('The project has already been saved.')
  } else {
    if (projects.some(item => item.title.toLowerCase() === project.title.toLowerCase())) {
      throw new Error('An entry with this title already exists.')
    }
    await writeFile(projectsFile, JSON.stringify([project, ...projects], null, 2) + '\n')
    console.log('Project saved.')
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
