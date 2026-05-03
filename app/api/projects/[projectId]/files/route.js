import { NextResponse } from 'next/server'
import { listProjectFiles } from '../../../../../src/lib/projects.js'

export const runtime = 'nodejs'

export async function GET(_request, context) {
  const { projectId } = await context.params

  try {
    const files = await listProjectFiles(projectId)
    return NextResponse.json({
      projectId,
      files,
    })
  } catch (error) {
    return NextResponse.json(
      {
        error: error.code === 'ENOENT' ? 'project_not_found' : 'bundle_read_failed',
        message:
          error.code === 'ENOENT' ? `No bundle found for id ${projectId}` : error.message,
      },
      { status: error.code === 'ENOENT' ? 404 : 500 },
    )
  }
}
