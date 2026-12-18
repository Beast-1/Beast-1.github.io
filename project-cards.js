import publishedProjects from './src/data/published-projects.json' with { type: 'json' }

export function appendPublishedProjects(stage) {
  const node = (tag, className, label) => {
    const element = document.createElement(tag)
    if (className) element.className = className
    if (label) element.textContent = label
    return element
  }

  for (const project of publishedProjects) {
    const article = node('article', 'project project-added')
    article.id = project.id

    const copy = node('div', 'project-copy')
    copy.append(
      node('p', 'project-kind', project.category),
      node('h3', '', project.title),
      node('p', '', project.description),
    )
    if (project.tech.length) copy.append(node('p', 'stack', project.tech.join(' · ')))
    if (project.link) {
      const link = node('a', 'project-link', 'View project')
      link.href = project.link
      const arrow = node('span', '', '↗')
      arrow.setAttribute('aria-hidden', 'true')
      link.append(arrow)
      copy.append(link)
    }

    const art = node('div', 'project-art product-art')
    if (project.image) {
      const image = node('img')
      image.src = project.image
      image.alt = ''
      image.loading = 'lazy'
      image.referrerPolicy = 'no-referrer'
      art.append(image)
    } else {
      art.append(node('p', 'project-cover-title', project.title))
      art.setAttribute('aria-hidden', 'true')
    }

    article.append(copy, art)
    stage.append(article)
  }
}
