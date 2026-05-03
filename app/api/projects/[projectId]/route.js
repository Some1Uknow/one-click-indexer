import { NextResponse } from 'next/server'
import { getProject } from '../../../../src/lib/projects.js'

export const runtime = 'nodejs'

export async function GET(_request, context) {
  const { projectId } = await context.params

  try {
    const payload = await getProject(projectId)
    return NextResponse.json(payload)
  } catch (error) {
    return NextResponse.json(
      {
        error: error.code === 'ENOENT' ? 'project_not_found' : 'project_read_failed',
        message: error.code === 'ENOENT' ? `No project found for id ${projectId}` : error.message,
      },
      { status: error.code === 'ENOENT' ? 404 : 500 },
    )
  }
}
