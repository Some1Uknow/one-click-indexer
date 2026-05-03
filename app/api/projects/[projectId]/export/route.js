import { exportProjectZip } from '../../../../../src/lib/projects.js'

export const runtime = 'nodejs'

export async function GET(_request, context) {
  const { projectId } = await context.params

  try {
    const { archive, filename } = await exportProjectZip(projectId)

    return new Response(archive, {
      status: 200,
      headers: {
        'content-type': 'application/zip',
        'content-disposition': `attachment; filename="${filename}"`,
        'cache-control': 'no-store',
      },
    })
  } catch (error) {
    return Response.json(
      {
        error: error.code === 'ENOENT' ? 'project_not_found' : 'bundle_export_failed',
        message:
          error.code === 'ENOENT' ? `No bundle found for id ${projectId}` : error.message,
      },
      { status: error.code === 'ENOENT' ? 404 : 500 },
    )
  }
}
